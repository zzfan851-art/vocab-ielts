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
- 每日配额：`ai_usage` 表，每人 24 小时 20 次；模型调用前先调用 `reserve_ai_usage` 原子预占，有效结果用 `finalize_ai_usage` 结算，失败/无效 JSON 用 `release_ai_usage` 释放。
- 先执行 SQL（函数缺失时函数会返回“配额检查失败”）：`sql/ai-usage.sql`
- 数据表与 RPC SQL：`sql/ai-usage.sql`
