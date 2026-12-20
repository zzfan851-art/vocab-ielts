// From repository root, Node 24. Offline checks for remediation of ed5ed7b. Nonzero exit on failed expectations.
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import vm from 'node:vm';
const load=f=>import(pathToFileURL(resolve(f)).href);
const read=f=>readFileSync(f,'utf8');
function check(label,ok,actual){console.log(ok?'PASS':'FAIL',label,actual);if(!ok)process.exitCode=1}
const {recordWordError}=await load('vocab-round.js');
const {mergeCet4WordRecord}=await load('data-compat.js');
const state={words:{}},now=Date.now();
const w=recordWordError(state,'abandon',now);
for(const f of ['cet4-features.js','cet6-features.js']){
 const filters=read(f).match(/const due = lib\.words\.filter[^;]+;\s*const fresh = lib\.words\.filter[^;]+;/)[0];
 const n=vm.runInNewContext(filters+';due.length+fresh.length',{lib:{words:[{word:'abandon'}]},words:state.words,isAutoSchedulable:()=>true,now:now+86400000});
 check(f+' first miss, exit, next day',n===1,n);
}
const merged=mergeCet4WordRecord({status:'mastered',lastAt:new Date(now-86400000).toISOString()},w);
check('latest mistake survives merge',merged.status==='learning',merged.status);
const {stepSmtp}=await load('ops-autopilot/steps/smtp.mjs');
const cfg={mailer_autoconfirm:false};
let recover=false;
try{await stepSmtp({env:{SUPABASE_PROJECT_REF:'test',MAIL_FROM:'test@example.invalid',TEST_EMAIL:'test@example.invalid',BREVO_SMTP_KEY:'mock',BREVO_SMTP_USER:'mock'},log:{info(){},warn(){},error(){}},sm:{getAuthConfig:async()=>({...cfg}),patchAuthConfig:async(_,patch)=>Object.assign(cfg,patch)},state:{smtp:{domainReady:true}},saveState(){},status:{},mailerFactory:()=>({}),request:async(_,url)=>{recover=url.endsWith('/recover');throw Error('mock timeout')}})}catch(e){if(e.message!=='mock timeout')throw e}
if(!recover)throw Error('recover path not reached');
check('confirmation still required after timeout',cfg.mailer_autoconfirm===false,{autoconfirm:cfg.mailer_autoconfirm});
const backup=await load('recovery-backup.js');
const {legacyKey,eligible,commitRecovery}=await load('legacy-recovery.js');
const key=legacyKey+':user:a',raw='{"old":1}',before='{"before":1}';
const map=new Map([[legacyKey,raw],[key,before]]);
const store={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
const claim='local:test',next={before:1,old:1};
const rec=backup.writeMergeBackup(store,key,{kind:'legacy',before,after:JSON.stringify(next),targetId:'a',claim});
commitRecovery(store,key,raw,before,next,claim);
const {claimKey}=await load('legacy-recovery.js');
const undo=()=>backup.undoLocalMerge(store,key,rec,'a',claimKey);
const changed=new Map(map);
store.setItem(key,'{"before":1,"old":1,"later":1}');
let blocked=false;
try{undo()}catch{blocked=true}
check('post-import progress preserved',blocked&&!!JSON.parse(store.getItem(key)).later&&!eligible(store),store.getItem(key));
// Restore the isolated fixture to simulate an immediate undo without intervening study.
for(const [k,v] of changed)store.setItem(k,v);
undo();
check('legacy import available after local undo',eligible(store)&&store.getItem(key)===before&&store.getItem(key+':cloud')==='paused',eligible(store));
const {validateGrade}=await load('supabase/functions/ai-grade/validate.js');
const grade={band:6,summary:'ok',strengths:['ok'],improvements:['ok'],sampleAnswers:['ok'],criteria:Object.fromEntries(['fluency','lexical','grammar'].map(k=>[k,{score:6,comment:'ok'}]))};
const empty=validateGrade('speaking',{...grade,sampleAnswers:[' ']});
check('reject blank sample',!empty.ok,empty);
const code=stripTypeScriptTypes(read('supabase/functions/ai-grade/index.ts').replace(/^import .*$/gm,''));
for(const invalid of [true,false]){
 let handler;const calls=[];
 vm.runInNewContext(code,{Deno:{env:{get:()=> 'test'},serve:fn=>handler=fn},createClient:()=>({auth:{getUser:async()=>({data:{user:{id:'u'}}})},rpc:async name=>{calls.push(name);return {data:name==='reserve_ai_usage'?{reserved:true,id:'1',remaining:19}:false,error:null}}}),validateGrade,Response,fetch:async()=>new Response(invalid?'bad json':JSON.stringify({choices:[{message:{content:JSON.stringify(grade)}}]}))});
 let status;
 try{status=(await handler(new Request('https://example.invalid/',{method:'POST',body:JSON.stringify({kind:'speaking',transcript:'answer '.repeat(10)})}))).status}catch(e){status=e.name}
 if(invalid)check('invalid upstream body releases quota',calls.includes('release_ai_usage')&&status===502,{status,calls});
 else check('finalize false is handled',calls.includes('finalize_ai_usage')&&status>=400,{status,calls});
}
