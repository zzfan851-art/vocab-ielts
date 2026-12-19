# Vocab IELTS · Ops Autopilot（24h 值守后台）

一个常驻在 Mac 上的自动运维服务，用 Supabase Management API 和邮件服务 API 完成两件事，并长期看护：

1. **邮件服务**：给 `ielts.games` 做发信域名认证 → 写入 Supabase SMTP → 测试发信 → 重新开启「确认电子邮件」→ 注册请求验证与测试账号清理。任一环节失败时恢复进入前的原邮箱验证策略，不因测试失败改写真实用户注册要求；请求接受、实际收件、清理结果分别记录。
2. **数据库迁移**仅支持单次手动复制。常驻服务完成 SMTP 后直接进入看护，旧 migrate 状态也不会触发复制。
3. **24h 只读看护**：每 5 分钟检查项目状态、Auth 健康、邮箱验证开关、SMTP 配置、邮件域名认证、站点可用性、证书剩余天数；不修改认证配置，连续异常/恢复发送告警邮件、写状态报告；同时用查询保活免费项目（避免 7 天无活动被暂停）。

## 前置条件（一次性）

| 凭据 | 获取方式 | 必填 |
|---|---|---|
| Supabase PAT | https://supabase.com/dashboard/account/tokens → New token | ✅ |
| Brevo API Key | https://app.brevo.com → SMTP & API → API Keys | ✅（用 Brevo 时） |
| Brevo SMTP 凭据 | Brevo → SMTP & API → SMTP 页签（登录邮箱 + SMTP Key） | ✅（用 Brevo 时） |
| 测试收件邮箱 | 你自己的邮箱 | ✅ |
| DNSPod Token（可选） | DNSPod → 用户中心 → 密钥管理 → Token，权限勾选「域名 DNS 修改」，格式 `ID,TOKEN` | 可选 |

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

## 数据库复制

先在隔离环境准备独立空项目，应用 supabase-schema.sql、operations.sql 和 sql/ 下的相关业务脚本，另行核对交友模块的六张表（仓库未提供完整 DDL），核对 Auth 版本、扩展、RLS、密钥和函数。仅在获得授权且已验证备份、暂停源端写入后，设置 SUPABASE_PROJECT_REF 和 MIGRATE_TARGET_REF，并用 run.mjs 的 --once 与 --migrate=源ref:目标ref 同时确认。旧 MIGRATE_AUTH 不再触发切换。

源库仅执行一次只读快照。未登记的业务表或目标端启用的自定义插入触发器会阻止复制，消息推送等触发器需在复制核验后再配置。目标库锁表、检查空表、插入、比对内容并重置自增列，任何错误都应中止。数据量需符合管理 API 单次请求和超时限制。超时后先独立检查目标库，禁止盲目重试。脚本不创建项目、不切换站点、不生成部署包。切换前另行核对源端增量、登录、推送及业务表。旧项目和备份继续保留。

## 安全

- PAT / API Key 只保存在本机 `ops-autopilot/.env`（gitignore 已排除，也不会进入发布包）。
- PAT 权限很大，建议值守稳定后吊销或轮换。
- 服务只读/写你自己的 Supabase 与邮件服务，不接触 EdgeOne 账号（上传部署包由你完成）。
