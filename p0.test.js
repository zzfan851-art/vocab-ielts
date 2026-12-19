import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {storageKey,syncState,deleteState,MissingCloudState} from "./account-sync.js";
import {stepMigrate,tables} from "./ops-autopilot/steps/migrate.mjs";
import {checkFile} from "./scripts/package-safety.mjs";

test("P0-1 guest, legacy and users have distinct keys",()=>{
  assert.equal(new Set(["vocab-ielts-data-v2",...[null,"a","b","guest"].map(storageKey)]).size,5);
});

function clientFor(reply){
  return {from(table){
    assert.equal(table,"user_state");
    const filters={};
    let action="read",value;
    return {
      update(v){action="update";value=v;return this;},
      delete(){action="delete";return this;},
      insert(v){action="insert";value=v;return this;},
      eq(k,v){filters[k]=v;return this;},
      setHeader(k,v){assert.equal(k,"x-vocab-base");assert.equal(v,action==="insert"?"new":value?filters.updated_at:v);return this;},
      select(){return this;},
      maybeSingle(){return reply(action,filters,value);}
    };
  }};
}
test("P0-2 stale async read cannot merge or write after account change",async()=>{
  let active=true;
  const client=clientFor(async action=>{
    assert.equal(action,"read");
    await Promise.resolve();
    active=false;
    return {data:{payload:{secret:true}}};
  });
  await syncState(client,"a",()=>active,()=>assert.fail("stale merge"));
});
test("P0-3 competing insert and update re-read before retry",async()=>{
  let reads=0;
  const client=clientFor((op,filters,value)=>{
    if(op==="read"){
      reads++;
      return {data:reads===1?null:{payload:{remote:reads},updated_at:new Date(reads).toISOString()}};
    }
    if(op==="insert")return {error:{code:"23505"}};
    assert.deepEqual(filters,{user_id:"a",updated_at:new Date(reads).toISOString()});
    if(reads===2)return {data:null};
    assert.deepEqual(value.payload,{local:1,remote:3});
    return {data:{user_id:"a"}};
  });
  await syncState(client,"a",()=>true,remote=>({...remote,local:1}));
  assert.equal(reads,3);
});
const source="a".repeat(20),target="b".repeat(20);
const env={SUPABASE_PROJECT_REF:source,MIGRATE_TARGET_REF:target};
test("P0-4 missing or mismatched approval fails before I/O",async()=>{
  for(const confirmation of [undefined,"",target+":"+source])
    await assert.rejects(stepMigrate({env,confirmation}),/confirmation required/);
});
test("P0-5 reject self-copy and incomplete snapshots without writing",async()=>{
  await assert.rejects(stepMigrate({env:{...env,MIGRATE_TARGET_REF:source},confirmation:source+":"+source}),/confirmation required/);
  const sm={async query(ref){assert.equal(ref,source);return [];}};
  await assert.rejects(stepMigrate({env,sm,confirmation:source+":"+target}),/Incomplete snapshot/);
});
test("P0-6 migration covers every declared business table",()=>{
  const files=["supabase-schema.sql","operations.sql",...["ai-usage","client-events","daily-activity","push-reminders"].map(n=>"sql/"+n+".sql")];
  const names=files.flatMap(f=>[...readFileSync(f,"utf8").matchAll(/create table if not exists ([\w.]+)/gi)].map(m=>m[1]));
  const partners=readFileSync("partners.js","utf8");
  for(const [,name] of partners.matchAll(/\.from\(['"]([a-z_]+)['"]\)/g))names.push("public."+name);
  assert.deepEqual([...tables].sort(),["auth.users","auth.identities",...new Set(names)].sort());
});
test("P0-7 refuse deploy keys, nested secrets and renamed private keys",()=>{
  const root=mkdtempSync(join(tmpdir(),"vocab-p0-"));
  try{
    for(const name of [".github-deploy-key","a/.github-deploy-key.pub","dir/.env","x.pem"])
      assert.throws(()=>checkFile(root,name),/Unsafe package path/);
    writeFileSync(join(root,"notes.txt"),"-----BEGIN "+"OPENSSH PRIVATE KEY-----");
    assert.throws(()=>checkFile(root,"notes.txt"),/Unsafe package file/);
  }finally{rmSync(root,{recursive:true,force:true});}
});
test("P0-8 hostile imported plan cannot inject study markup",async()=>{
  const src=readFileSync("cet6.js","utf8").replace(/^import .*$/gm,"");
  const boxes=[];
  const document={createElement:()=>({}),getElementById:id=>boxes.find(b=>b.id===id)||({prepend:b=>boxes.push(b)}),body:{append(){}}};
  globalThis.p0Document=document;
  const {mountJourney}=await import("data:text/javascript,"+encodeURIComponent("const document=globalThis.p0Document;const split=()=>[1,2,3];"+src));
  delete globalThis.p0Document;
  const bad='<img src=x onerror="alert(1)">';
  mountJourney({data:()=>({journey:{"ielts-plan":{value:{minutes:bad,weak:bad,goal:bad}}}})});
  assert.doesNotMatch(boxes[0].innerHTML,/<img/);
  assert.match(boxes[0].innerHTML,/每日 30 分钟/);
});

test("known missing cloud row requires manual consent to recreate",async()=>{
  const client=clientFor(op=>{assert.equal(op,"read");return {data:null};});
  await assert.rejects(syncState(client,"a",()=>true,()=>assert.fail(),()=>false),MissingCloudState);
});
test("cloud deletion during a competing update cannot become an insert",async()=>{
  const ops=[];
  const client=clientFor(op=>{
    ops.push(op);
    return {data:ops.length===1?{payload:{},updated_at:new Date().toISOString()}:null};
  });
  await assert.rejects(syncState(client,"a",()=>true,()=>({})),MissingCloudState);
  assert.deepEqual(ops,["read","update","read"]);
});
test("reject malformed cloud payload before merge",async()=>{
  for(const payload of [[],true,"text",null]){
    const client=clientFor(()=>({data:{payload,updated_at:new Date().toISOString()}}));
    await assert.rejects(syncState(client,"a",()=>true,()=>assert.fail()),/Invalid cloud state/);
  }
});
test("delete checks the exact account and version and rejects a lost race",async()=>{
  const updated_at="2026-12-01T00:00:00.123456Z";
  const client=clientFor((op,filters)=>{
    if(op==="read")return {data:{updated_at}};
    assert.equal(op,"delete");
    assert.deepEqual(filters,{user_id:"a",updated_at});
    return {data:null};
  });
  await assert.rejects(deleteState(client,"a",()=>true),/变更/);
});
test("account change while checking cloud row cancels deletion",async()=>{
  let active=true;
  const client=clientFor(op=>{
    assert.equal(op,"read");
    active=false;
    return {data:{updated_at:new Date().toISOString()}};
  });
  await deleteState(client,"a",()=>active);
});
