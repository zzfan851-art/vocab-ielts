import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
const db=new PGlite();
try{
await db.exec("create role authenticated;create table public.user_state(user_id text primary key,payload jsonb not null,updated_at timestamptz not null default now());grant all on public.user_state to authenticated;");
const sql=readFileSync('sql/user-state-guard.sql','utf8');
await db.exec(sql);await db.exec(sql);
await db.exec('set role authenticated');
const header=base=>db.query("select set_config('request.headers',$1,false)",[JSON.stringify({'x-vocab-base':base})]);
const insert="insert into user_state(user_id,payload) values ('u','{}')";
const update="update user_state set payload='{\"changed\":true}'";
const del="delete from user_state";
const read=async()=>(await db.query('select updated_at::text as v,payload from user_state')).rows[0];
await assert.rejects(db.exec(insert),/UPGRADE_REQUIRED/);
await header('new');await db.exec(insert);
const original=await read();
await header(undefined);
for(const q of [insert+" on conflict(user_id) do update set payload=excluded.payload",update,del])await assert.rejects(db.exec(q),/UPGRADE_REQUIRED/);
assert.deepEqual(await read(),original);
await header(original.v);await db.exec(update);
const next=await read();assert.notEqual(next.v,original.v);
for(const q of [update,del])await assert.rejects(db.exec(q),/VERSION_CONFLICT/);
assert.deepEqual(await read(),next);
await header(next.v);await db.exec(del);assert.equal(await read(),undefined);
console.log("PASS: legacy writes blocked, matching version allowed, stale updates and deletes blocked");
}finally{await db.close()}
