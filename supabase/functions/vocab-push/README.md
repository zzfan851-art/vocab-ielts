# Vocab IELTS 手机推送部署

本版本沿用现有的提醒时间，每台已登录并主动开启通知的设备按当地时区收到每日复习提醒。设备可单独关闭推送。每天每个设备最多尝试发送一次，发送失败会计入函数日志。

1. 在现有 Supabase 项目执行 `sql/push-reminders.sql`。
2. 使用 `npx web-push generate-vapid-keys` 生成一组长期使用的 VAPID 密钥。将 `VAPID_PUBLIC_KEY`、`VAPID_PRIVATE_KEY`、`VAPID_SUBJECT`（运营邮箱的 `mailto:` 地址）以及随机生成的 `VOCAB_PUSH_CRON_SECRET` 存在 Supabase Edge Function Secrets。随机值可以使用 `openssl rand -hex 32` 生成。
3. 部署函数 `supabase functions deploy vocab-push --project-ref <项目编号> --no-verify-jwt --use-api`。函数 GET 只提供公开公钥，定时发送 POST 由独立密钥保护。
4. 在同一项目启用 pg_cron 和 pg_net。在 Vault 保存项目 URL 为 `vocab_push_project_url`，将同一个定时密钥保存为 `vocab_push_cron_secret`。在 SQL 编辑器执行下面的定时任务语句。

```sql
select cron.schedule(
 'vocab-ielts-daily-push',
 '* * * * *',
 $job$
 select net.http_post(
  url := (select rtrim(decrypted_secret,'/') from vault.decrypted_secrets where name='vocab_push_project_url') || '/functions/v1/vocab-push',
  headers := jsonb_build_object(
   'Content-Type','application/json',
   'X-Vocab-Push-Secret',(select decrypted_secret from vault.decrypted_secrets where name='vocab_push_cron_secret')
  ),
  body := '{}'::jsonb,
  timeout_milliseconds := 60000
 );
 $job$
);
```

5. 将 EdgeOne ZIP 上传到正式项目。用 iPhone 主屏幕安装版和 Android Chrome 登录测试账号，把提醒时间设在几分钟后，在账户里点「开启手机推送」。退出或锁屏，确认能到达通知栏、点击后回到 App。然后关闭推送并确认不会继续发送。

待发送订阅会批量领取并标记，避免多台执行器重复发送。过期订阅由发送端清理。遇到浏览器权限或推送服务失败时，用户可重新开启，并在 Edge Function 日志核对发送计数。
