import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const {PGlite}=createRequire(import.meta.url)("@electric-sql/pglite");
const db=new PGlite();
try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$select current_setting('test.actor',true)::uuid$$;
    set test.actor='11111111-1111-4111-8111-111111111111';`);
  await db.exec(readFileSync("operations.sql","utf8"));
  await assert.rejects(db.query("select public.vocab_operations_today()"),/Operator access required/);
  await db.exec("insert into auth.users values(auth.uid());insert into vocab_ops.admins values(auth.uid());");
  for(const kind of ["signup_failed","sync_failed","study_started","study_completed","quiz_completed"]){
    await db.query("select public.vocab_record_event(gen_random_uuid(),gen_random_uuid(),$1,now(),$2) from generate_series(1,2)",[kind,kind.endsWith("failed")?"RATE_LIMIT":null]);
  }
  const report=(await db.query("select public.vocab_operations_today() as report")).rows[0].report;
  assert.deepEqual(report.counts,{signup_failed:1,sync_failed:1,study_started:1,study_completed:1,quiz_completed:1});
  assert.equal(report.errors.length,4);
  assert.ok(report.errors.every(row=>row.error_code==="RATE_LIMIT"&&row.occurred_at&&!row.actor));
  console.log("Operator permissions, deduplication, counts and error codes passed");
}finally{await db.close();}
