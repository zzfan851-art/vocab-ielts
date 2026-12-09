# Vocab IELTS · Ops Autopilot（24h 值守后台）

一个常驻在 Mac 上的自动运维服务，用 Supabase Management API 和邮件服务 API 完成两件事，并长期看护：

1. **邮件服务**：给 `ielts.games` 做发信域名认证 → 写入 Supabase SMTP → 测试发信 → 重新开启「确认电子邮件」→ 端到端注册验证。失败会自动回退到「不要求邮箱验证」，保证用户始终能注册。
2. **数据库迁移**：新建新加坡（或东京）项目 → 迁移表结构、函数、业务数据、账号密码（可直接登录）→ 验证登录 → 切换仓库里的 `supabase-config.js` → 重新构建部署包。旧项目保留可回滚。
3. **24h 看护**：每 5 分钟检查项目状态、Auth 健康、邮箱验证开关、SMTP 配置、邮件域名认证、站点可用性、证书剩余天数；异常自动修正可修项、发告警邮件、写状态报告；同时用查询保活免费项目（避免 7 天无活动被暂停）。

## 前置条件（一次性）

| 凭据 | 获取方式 | 必填 |
|---|---|---|
| Supabase PAT | https://supabase.com/dashboard/account/tokens → New token | ✅ |
| Brevo API Key | https://app.brevo.com → SMTP & API → API Keys | ✅（用 Brevo 时） |
| Brevo SMTP 凭据 | Brevo → SMTP & API → SMTP 页签（登录邮箱 + SMTP Key） | ✅（用 Brevo 时） |
| 测试收件邮箱 | 你自己的邮箱 | ✅ |
| DNSPod Token（可选） | DNSPod → 用户中心 → 密钥管理 → Token，权限勾选「域名 DNS 修改」，格式 `ID,TOKEN` | 可选 |
| EdgeOne 部署 | 迁移完成后把新包重新上传（这一步只能你操作） | 手动 |

> Resend 也能用（`MAIL_PROVIDER=resend`），但它的 API 在国内需要代理，24h 值守默认用 Brevo（国内直连）。

## 安装与启动

```bash
cd vocab-ielts/ops-autopilot
cp .env.example .env      # 填写必填项；不要提交 .env
bash install.sh           # 自检 + 安装 launchd 常驻服务（开机自启/崩溃自拉）
```

常用命令：

```bash
node run.mjs --once       # 手动推进一次（调试/补跑）
node selftest.mjs         # 离线自检
bash uninstall.sh         # 停止并卸载常驻服务
```

## 状态与日志

- `OPS-STATUS.md`：当前阶段、待添加的 DNS 记录、迁移进度、最近异常。
- `opsstatus.json`：机器可读状态。
- `logs/`：按天日志 + launchd 输出。
- `backups/`：迁移前自动备份 `supabase-config.js`（回滚用）。

## 迁移与回滚

- 迁移成功后 `supabase-config.js` 会指向新项目，并生成新的 `Vocab-IELTS-<版本>-EdgeOne.zip`；你只需要重新上传到 EdgeOne。
- 旧项目**不要立刻删除**：观察 7 天，确认无问题再删。回滚时把 `backups/` 里的旧配置复制回 `supabase-config.js` 并重新构建即可。
- `MIGRATE_AUTH=false` 时只准备新项目、不切换，适合先演练。

## 安全

- PAT / API Key 只保存在本机 `ops-autopilot/.env`（gitignore 已排除，也不会进入发布包）。
- PAT 权限很大，建议值守稳定后吊销或轮换。
- 服务只读/写你自己的 Supabase 与邮件服务，不接触 EdgeOne 账号（上传部署包由你完成）。
