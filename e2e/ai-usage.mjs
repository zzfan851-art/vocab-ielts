// Standalone PostgreSQL check for atomic AI quota reservation. No network.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const {PGlite}=createRequire(import.meta.url)("@electric-sql/pglite");
const db=new PGlite();
try {
  await db.exec("create schema auth; create table auth.users(id uuid primary key); create role service_role; create role anon; create role authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;");
  await db.exec(readFileSync(new URL("../sql/ai-usage.sql",import.meta.url),"utf8"));
  for(const fn of ['reserve_ai_usage(uuid,text)','finalize_ai_usage(text,integer)','release_ai_usage(text)']){
    for(const role of ['anon','authenticated','service_role']){
      const result=await db.query("select has_function_privilege($1::name,$2::text,'execute') as allowed",[role,'public.'+fn]);
      assert.equal(result.rows[0].allowed,role==='service_role',role+' '+fn);
    }
  }
  const user="00000000-0000-0000-0000-000000000001";
  await db.exec(`insert into auth.users values ('${user}')`);
  const reserve=async()=>(await db.query(`select public.reserve_ai_usage('${user}','writing') as r`)).rows[0].r;
  const rows=await db.query(`select public.reserve_ai_usage('${user}','writing') as r from generate_series(1,20)`);
  assert.ok(rows.rows.every(x=>x.r.reserved));
  const first=rows.rows[0].r.id, second=rows.rows[1].r.id;
  const over=await reserve();
  assert.equal(over.reserved,false);
  assert.equal(over.used,20);
  assert.equal(over.remaining,0);
  assert.equal((await db.query(`select public.finalize_ai_usage('${first}',123) as ok`)).rows[0].ok,true);
  assert.equal((await db.query(`select public.finalize_ai_usage('${first}',456) as ok`)).rows[0].ok,false);
  assert.equal((await db.query(`select public.release_ai_usage('${first}') as ok`)).rows[0].ok,false);
  assert.equal((await db.query(`select public.release_ai_usage('${second}') as ok`)).rows[0].ok,true);
  const again=await reserve();
  assert.equal(again.reserved,true);
  assert.equal(again.used,20);
  await db.exec(`update public.ai_usage set pending_until=now()-interval '1 second' where id='${again.id}'`);
  assert.equal((await db.query(`select public.finalize_ai_usage('${again.id}',123) as ok`)).rows[0].ok,false);
  assert.equal((await reserve()).reserved,true);
  assert.equal((await db.query(`select public.release_ai_usage('${again.id}') as ok`)).rows[0].ok,true);
  const total=await db.query("select count(*)::int as n, count(tokens)::int as finalized from public.ai_usage");
  assert.deepEqual(total.rows[0],{n:20,finalized:1});
  await db.exec(`insert into public.ai_usage(user_id,kind,created_at) values ('${user}','writing',now()-interval '25 hours')`);
  await db.exec(`delete from public.ai_usage where tokens is null and id not in ('${first}','${again.id}')`);
  const after=await reserve();
  assert.equal(after.reserved,true,"old row outside 24h must not consume quota");
  console.log("AI quota reservation, settlement and release passed");
} finally {
  await db.close();
}
