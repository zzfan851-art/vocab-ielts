-- Run once in the existing Supabase project's SQL Editor.
create schema if not exists vocab_ops;
revoke all on schema vocab_ops from public, anon, authenticated;
create table if not exists vocab_ops.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table if not exists vocab_ops.events (
  id uuid primary key,
  occurred_at timestamptz not null,
  actor uuid not null,
  kind text not null,
  error_code text
);
create index if not exists vocab_ops_events_date on vocab_ops.events(occurred_at);

create or replace function public.vocab_record_event(
  event_id uuid, device_id uuid, event_kind text, event_time timestamptz, code text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if event_kind not in ('signup_failed','study_started','study_completed','quiz_completed','sync_failed')
    or event_kind is null or device_id is null or event_time is null
    or event_time < now() - interval '7 days' or event_time > now() + interval '5 minutes'
    or (code is not null and code !~ '^[A-Za-z0-9_-]{1,64}$') then
    raise exception 'Invalid event';
  end if;
  insert into vocab_ops.events values(event_id,least(event_time,now()),coalesce(auth.uid(),device_id),event_kind,code)
    on conflict(id) do nothing;
end $$;
revoke all on function public.vocab_record_event(uuid,uuid,text,timestamptz,text) from public;
grant execute on function public.vocab_record_event(uuid,uuid,text,timestamptz,text) to anon, authenticated;

create or replace function public.vocab_operations_today() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare midnight timestamptz := date_trunc('day', now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai';
begin
  if not exists(select 1 from vocab_ops.admins where user_id=auth.uid()) then
    raise exception 'Operator access required' using errcode='42501';
  end if;
  return jsonb_build_object('day',to_char(midnight at time zone 'Asia/Shanghai','YYYY-MM-DD'),
    'counts',(select coalesce(jsonb_object_agg(kind,n),'{}'::jsonb) from
      (select kind,count(distinct actor) n from vocab_ops.events where occurred_at>=midnight group by kind) c),
    'errors',(select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc),'[]'::jsonb) from
      (select occurred_at,kind,error_code from vocab_ops.events where occurred_at>=midnight
        and kind in ('signup_failed','sync_failed') order by occurred_at desc limit 50) e));
end $$;
revoke all on function public.vocab_operations_today() from public, anon;
grant execute on function public.vocab_operations_today() to authenticated;
