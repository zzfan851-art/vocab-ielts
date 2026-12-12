begin;
create schema if not exists vocab_push;
revoke all on schema vocab_push from public, anon, authenticated;

create table if not exists vocab_push.reminders (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription jsonb not null,
  reminder_time time not null,
  zone text not null,
  last_sent_day date
);
alter table vocab_push.reminders enable row level security;
create index if not exists vocab_push_reminders_owner on vocab_push.reminders(user_id);

create or replace function public.vocab_save_push_reminder(subscription jsonb, reminder_time time, zone text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  destination text := subscription->>'endpoint';
begin
  if uid is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if $2 is null or $3 is null or length($3)>100
     or not exists(select 1 from pg_catalog.pg_timezone_names where name=$3)
     or destination is null or length(destination)>2000
     or destination !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com)/[^[:space:]#]+$'
     or ($1#>>'{keys,p256dh}') is null or ($1#>>'{keys,p256dh}') !~ '^[A-Za-z0-9_-]{87}$'
     or ($1#>>'{keys,auth}') is null or ($1#>>'{keys,auth}') !~ '^[A-Za-z0-9_-]{22}$'
  then raise exception 'Invalid push subscription' using errcode='22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
  if not exists(select 1 from vocab_push.reminders r where r.endpoint=destination and r.user_id=uid)
     and (select count(*) from vocab_push.reminders r where r.user_id=uid)>=10
  then raise exception 'Device limit reached' using errcode='22023'; end if;
  insert into vocab_push.reminders as r(endpoint,user_id,subscription,reminder_time,zone)
  values(destination,uid,$1,$2,$3)
  on conflict(endpoint) do update set subscription=excluded.subscription,
    reminder_time=excluded.reminder_time, zone=excluded.zone
  where r.user_id=uid;
  if not found then raise exception 'Subscription belongs to a different account' using errcode='42501'; end if;
end $$;

create or replace function public.vocab_delete_push_reminder(push_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from vocab_push.reminders
  where endpoint=$1 and (user_id=auth.uid() or auth.role()='service_role');
$$;

create or replace function public.vocab_claim_push_reminders()
returns table(endpoint text, subscription jsonb)
language sql security definer set search_path = '' as $$
  with due as (
    select r.endpoint, clock.wall::date as day
    from vocab_push.reminders r
    cross join lateral (select pg_catalog.now() at time zone r.zone as wall) clock
    where clock.wall::time>=r.reminder_time
      and clock.wall<clock.wall::date+r.reminder_time+interval '30 minutes'
      and r.last_sent_day is distinct from clock.wall::date
    order by r.reminder_time,r.endpoint
    limit 200 for update of r skip locked
  )
  update vocab_push.reminders r set last_sent_day=due.day
  from due where r.endpoint=due.endpoint
  returning r.endpoint,r.subscription;
$$;

revoke all on function public.vocab_save_push_reminder(jsonb,time,text) from public,anon,authenticated;
revoke all on function public.vocab_delete_push_reminder(text) from public,anon,authenticated;
revoke all on function public.vocab_claim_push_reminders() from public,anon,authenticated;
grant execute on function public.vocab_save_push_reminder(jsonb,time,text) to authenticated;
grant execute on function public.vocab_delete_push_reminder(text) to authenticated,service_role;
grant execute on function public.vocab_claim_push_reminders() to service_role;
commit;
