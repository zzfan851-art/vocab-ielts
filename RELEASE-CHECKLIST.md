# Beta acceptance checklist — 1.3.2

## 公开公告
- [ ] 纯内部修复标记为 maintenance，标题统一为「解决了一些已知问题」，摘要留空、列表为空。细节仅写入 CHANGELOG.md。
- [ ] 功能更新标记为 feature，仅说明用户可见的变化和必要操作。隐私、数据迁移及需要用户操作的风险须单独明确告知。

## Completed in source
- [x] Learning engine extracted and unit-tested
- [x] One study card commits one review result
- [x] Local date / streak calculation is locale-independent
- [x] User-entered vocabulary is escaped before HTML rendering
- [x] Local-first storage and offline sync status
- [x] Custom vocabulary timestamp merge and deletion tombstones
- [x] 172 curated terms with six topic categories
- [x] CSV import/export supports synonyms and collocations
- [x] PWA manifest, raster icons, Apple touch icon and service worker
- [x] iOS install guidance and install prompt for supported browsers
- [x] Automated tests pass in the build workspace
- [x] 0.8.1 offline-shell validation, EdgeOne preview detection, version-hash build and deploy script merged into one source
- [x] Daily quiz with 15 questions, resumable answers, mistake review and one review event
- [x] Foreground-only study timing (10 minutes minimum, one session per study run)
- [x] Operations dashboard (`?ops=1`) with admin-only RPC and a retrying local event queue
- [x] Google Fonts dependency removed; system font stack used instead (better for mainland China networks)
- [x] Small-phone layout overflow fixed; metric cards compacted; quiz entry and dialogs aligned with the design system
- [x] Production build passes and injects a service-worker cache hash
- [x] Supabase functions verified against the live project: `vocab_record_event` accepts valid events (204) and rejects invalid ones (400); `vocab_operations_today` is locked for non-authenticated callers (401)

## Required before public beta
- [ ] Run `npm install`, `npm test`, and `npm run build` on the owner's Mac
- [ ] Confirm the real Supabase project URL and anon/publishable key in `supabase-config.js`
- [ ] Confirm `supabase-schema.sql` and `operations.sql` are executed in the Supabase SQL Editor
- [ ] Insert the operator account into `vocab_ops.admins`
- [ ] Configure email confirmation and allowed redirect URLs
- [ ] Email delivery: beta can turn confirmation off, but public launch needs a custom SMTP (Supabase built-in email has a strict project-wide rate limit: signups fail with 429 `over_email_send_rate_limit`)
- [ ] Set Site URL and Redirect URLs to the deployed HTTPS domain so confirmation links do not point at localhost
- [ ] Deploy the `dist/` folder to the HTTPS domain (preview environment first)
- [ ] Verify sign-up, sign-in, sign-out and cross-device merge with two devices
- [ ] Verify iPhone Safari Add to Home Screen and Android Chrome install
- [ ] Verify airplane-mode launch, offline study, reconnect and sync
- [ ] Verify the daily quiz unlock rule on a real phone (goal + real 10-minute foreground session)
- [ ] Review the vocabulary entries and add the next batches toward 5,000

## 正式域名上线后
- [ ] ICP 备案通过，EdgeOne 绑定 `ielts.games` 并签发 HTTPS 证书
- [ ] `ops-autopilot/.env` 设置 `WATCH_SITE=1` 并重启值守服务（自动开启邮箱验证）
- [ ] 网站页脚展示 ICP 备案号并链接 beian.miit.gov.cn
- [ ] 真机走一遍注册/登录/同步/离线安装

## Release boundary
This package is a PWA beta candidate. It is not yet a signed native iOS/Android binary and has not been submitted to App Store or Google Play.
