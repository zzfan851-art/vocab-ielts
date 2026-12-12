-- 交友消息推送：新消息触发 Edge Function 给收件人的所有已订阅设备发送系统通知。
-- 依赖：pg_net、vault 中的 vocab_push_project_url / vocab_push_cron_secret，
-- 以及已部署的 vocab-push Edge Function。
begin;

create or replace function public.vocab_notify_friend_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  project_url text;
  cron_secret text;
  sender_name text;
begin
  if new.sender is null or new.recipient is null or new.sender = new.recipient then
    return new;
  end if;

  select decrypted_secret into project_url from vault.decrypted_secrets where name = 'vocab_push_project_url';
  select decrypted_secret into cron_secret from vault.decrypted_secrets where name = 'vocab_push_cron_secret';
  if project_url is null or cron_secret is null then
    return new;
  end if;

  select coalesce(nullif(display_name, ''), '学习伙伴')
    into sender_name
    from public.partner_profiles
    where user_id = new.sender;

  perform net.http_post(
    url := rtrim(project_url, '/') || '/functions/v1/vocab-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Vocab-Push-Secret', cron_secret
    ),
    body := jsonb_build_object(
      'type', 'message',
      'recipient', new.recipient,
      'sender', new.sender,
      'sender_name', coalesce(sender_name, '学习伙伴'),
      'body', left(regexp_replace(coalesce(new.body, ''), '\s+', ' ', 'g'), 100),
      'message_id', new.id
    ),
    timeout_milliseconds := 15000
  );
  return new;
exception when others then
  -- 推送失败不能影响消息写入。
  return new;
end $$;

revoke all on function public.vocab_notify_friend_message() from public, anon, authenticated;

drop trigger if exists vocab_friend_message_push on public.messages;
create trigger vocab_friend_message_push
after insert on public.messages
for each row execute function public.vocab_notify_friend_message();


-- Edge Function 通过 RPC 读取收件人订阅（vocab_push schema 不暴露给 PostgREST）。
create or replace function public.vocab_claim_message_subscriptions(target uuid)
returns table(endpoint text, subscription jsonb)
language sql
security definer
set search_path = public, pg_temp
as $$
  select r.endpoint, r.subscription
  from vocab_push.reminders r
  where r.user_id = target;
$$;
revoke all on function public.vocab_claim_message_subscriptions(uuid) from public, anon, authenticated;
grant execute on function public.vocab_claim_message_subscriptions(uuid) to service_role;

commit;
