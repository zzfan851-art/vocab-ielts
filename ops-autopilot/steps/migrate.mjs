import {sqlQuoteJson} from "../lib/core.mjs";

// Only copy into a separately provisioned, empty target. No cutover here.
export const tables=Object.freeze([
  "auth.users","auth.identities","public.user_state","vocab_ops.admins",
  "vocab_ops.events","vocab_ops.app_visits","public.ai_usage",
  "public.client_events","vocab_push.reminders",
  "public.partner_profiles","public.friend_requests","public.friendships",
  "public.blocks","public.partner_reports","public.messages"
]);

async function readSnapshot(sm,source){
  // One statement, one MVCC snapshot. Keep bigint and nested JSON as SQL text.
  const inventory=`select string_agg(n.nspname||'.'||c.relname, ',')
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('public','vocab_ops','vocab_push')
      and c.relkind in ('r','p') and not c.relispartition
      and n.nspname||'.'||c.relname not in (${tables.map(t=>"'"+t+"'").join(",")})`;
  const sql=tables.map(table=>`
    select '${table}' as name, (${inventory}) as unknown_tables, count(*)::text as n,
      coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text as body,
      (select string_agg(attname, ',' order by attname) from pg_attribute
       where attrelid='${table}'::regclass and attnum>0 and not attisdropped
         and attgenerated='') as cols from ${table} t`).join(" union all ");
  const result=await sm.query(source,sql).catch(()=>{throw Error("Source snapshot failed");});
  const rows=result?.rows??result?.result??result?.data??result;
  if(!Array.isArray(rows)||rows.length!==tables.length)throw Error("Incomplete snapshot");
  if(rows.some(row=>row.unknown_tables!==null))throw Error("Unmapped source tables");
  return tables.map(table=>{
    const row=rows.find(r=>r.name===table);
    if(!row||typeof row.body!=="string"||!/^\d+$/.test(row.n)||
       !/^[a-z_][a-z_0-9]*(,[a-z_][a-z_0-9]*)*$/.test(row.cols||""))
      throw Error("Invalid snapshot: "+table);
    const records=JSON.parse(row.body);
    if(!Array.isArray(records)||records.length!==Number(row.n))throw Error("Row count mismatch: "+table);
    return {table,body:row.body,cols:row.cols.split(",").map(c=>'"'+c+'"').join(",")};
  });
}

export async function stepMigrate({env,sm,log,confirmation}){
  const source=env.SUPABASE_PROJECT_REF,target=env.MIGRATE_TARGET_REF;
  if(![source,target].every(ref=>typeof ref==="string"&&/^[a-z0-9]{20}$/.test(ref))||
     source===target||confirmation!==source+":"+target)
    throw Error("Explicit source and target confirmation required");
  const snapshot=await readSnapshot(sm,source);
  const commands=["begin", "lock table "+tables.join(",")+" in access exclusive mode nowait"];
  for(const table of tables){
    commands.push(`do $$ begin if exists(select from ${table}) then
      raise exception 'Target not empty: ${table}'; end if; end $$`);
  }
  // Never replay notification or other application triggers during backfill.
  commands.push(`do $$ begin if exists(select from pg_trigger where
    tgrelid in (${tables.map(t=>"'"+t+"'::regclass").join(",")})
    and not tgisinternal and tgenabled<>'D' and (tgtype & 4)<>0)
    then raise exception 'Unexpected insert triggers'; end if; end $$`);
  for(const {table,cols,body} of snapshot){
    const input=sqlQuoteJson(body);
    commands.push(`insert into ${table} (${cols}) overriding system value
      select ${cols} from jsonb_populate_recordset(null::${table},${input}::jsonb)`);
  }
  for(const {table,body} of snapshot){
    // Compare multisets, including generated columns. Avoid embedding row
    // contents inside a fixed dollar-quoted procedural block.
    commands.push(`select 1 / (not exists(
      (select to_jsonb(t) from ${table} t except all select value from jsonb_array_elements(${sqlQuoteJson(body)}::jsonb))
      union all
      (select value from jsonb_array_elements(${sqlQuoteJson(body)}::jsonb) except all select to_jsonb(t) from ${table} t)
    ))::int`);
  }
  for(const table of tables){
    commands.push(`do $$ declare col text; next_id bigint; begin
      for col in select attname from pg_attribute where attrelid='${table}'::regclass
        and attnum>0 and not attisdropped and attidentity<>'' loop
        execute format('select coalesce(max(%I),0)+1 from ${table}',col) into next_id;
        execute format('alter table ${table} alter column %I restart with %s',col,next_id);
      end loop; end $$`);
  }
  commands.push("commit");
  try{await sm.query(target,commands.join(";\n")+";");}
  catch{throw Error("Target copy failed or status unknown. Inspect target before retrying.");}
  log.info("复制请求完成，未切换项目。请独立核验目标库和源库增量。");
  return true;
}
