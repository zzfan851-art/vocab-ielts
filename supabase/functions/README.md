# Supabase Edge Functions

## ai-grade

AI 批改（写作/口语），调用 DeepSeek API，密钥只存在 Edge Function 的 Secret 中。

部署步骤（本机已配置）：

```bash
export SUPABASE_ACCESS_TOKEN=<你的 PAT>
supabase secrets set DEEPSEEK_API_KEY=<你的 DeepSeek Key> --project-ref <project-ref>
supabase functions deploy ai-grade --project-ref <project-ref> --use-api
```

- 需要 JWT：只有登录用户可调用（匿名请求 401）
- 每日配额：`ai_usage` 表，每人 24 小时 20 次
- 数据表 SQL：`sql/ai-usage.sql`
