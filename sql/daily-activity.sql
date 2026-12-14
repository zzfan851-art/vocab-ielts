-- Apply after operations.sql. Additive, safe to rerun.
begin;
create table if not exists vocab_ops.app_visits (
  id uuid primary key,
  started_at timestamptz not null,
  account_id uuid,
  device_id uuid not null
);
revoke all on vocab_ops.app_visits from public, anon, authenticated;
create index if not exists app_visits_started on vocab_ops.app_visits(started_at);

create or replace function public.vocab_log_visit(visit_id uuid, browser_id uuid, started timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
  if started is null or started < now()-interval '7 days' or started > now()+interval '5 minutes'
    or visit_id is null or browser_id is null then raise exception 'Invalid visit'; end if;
  insert into vocab_ops.app_visits as v values(visit_id,least(started,now()),auth.uid(),browser_id)
  on conflict(id) do update set account_id=auth.uid()
  where v.account_id is null and v.device_id=excluded.device_id and auth.uid() is not null;
end $$;
revoke all on function public.vocab_log_visit(uuid,uuid,timestamptz) from public;
grant execute on function public.vocab_log_visit(uuid,uuid,timestamptz) to anon, authenticated;

create or replace function public.vocab_daily_activity()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Asia/Shanghai')::date;
  first_day date;
begin
  if not exists(select 1 from vocab_ops.admins where user_id=auth.uid()) then
    raise exception 'Operator access required' using errcode='42501';
  end if;
  select (min(started_at) at time zone 'Asia/Shanghai')::date into first_day from vocab_ops.app_visits;
  return (
    with days as (select today-i as day from generate_series(0,29) i),
    visits as (
      select (started_at at time zone 'Asia/Shanghai')::date as day, count(*) as sessions,
        count(distinct account_id) as accounts,
        count(distinct device_id) filter(where account_id is null) as guests
      from vocab_ops.app_visits where started_at >= ((today-29)::timestamp at time zone 'Asia/Shanghai') group by 1
    )
    select jsonb_build_object('generated',now(),'days',jsonb_agg(jsonb_build_object(
      'day',d.day,'sessions',coalesce(v.sessions,0),'accounts',coalesce(v.accounts,0),
      'guests',coalesce(v.guests,0)) order by d.day desc))
    from days d left join visits v using(day) where d.day>=first_day
  );
end $$;
revoke all on function public.vocab_daily_activity() from public,anon;
grant execute on function public.vocab_daily_activity() to authenticated;
commit;
