-- 1) 允许用户删除自己的云端数据（注销数据用）
drop policy if exists "Users can delete their own Vocab IELTS state" on public.user_state;
create policy "Users can delete their own Vocab IELTS state"
  on public.user_state
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2) 客户端事件上报字段长度约束，降低被塞垃圾数据的风险
alter table public.client_events drop constraint if exists client_events_length_check;
alter table public.client_events
  add constraint client_events_length_check
  check (
    char_length(coalesce(type,'')) <= 40
    and char_length(coalesce(detail,'')) <= 800
    and char_length(coalesce(page,'')) <= 200
    and char_length(coalesce(ua,'')) <= 400
  );

-- 3) 自动清理 30 天前的客户端事件（需要 pg_cron）
create extension if not exists pg_cron;
select cron.unschedule('purge-client-events-30d') where exists (select 1 from cron.job where jobname='purge-client-events-30d');
select cron.schedule('purge-client-events-30d','0 4 * * *',
  $cron$delete from public.client_events where created_at < now() - interval '30 days';$cron$);
