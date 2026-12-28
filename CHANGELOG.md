# Vocab IELTS · 1.4.1

- 同步精读批注和学习报告，按账号迁移 1.4.0 旧记录。
- 解决了一些已知问题。

# Vocab IELTS · 1.4.0

- 更新首页、逐字背词动效及七日概览。
- 雅思与四级增加精读、本机报告和模考界面优化。精读批注和报告按本机账号分开保存，不参与云同步。

# Vocab IELTS · 1.3.3

- 翻译查看修复：CSP 白名单与超时工具导入

---

# Vocab IELTS · 1.3.2

- 翻译 API 加入 CSP 白名单

---

# Vocab IELTS · 1.3.1

- 邮箱输入校验与登录提示文案修正

---

# Vocab IELTS · 1.3.0

- 缺陷复核修复：三模式全过才计入今日完成、错误按轮保存并在有错时安排 10 分钟复习、历史模式不跨轮复用、正确后延迟推进绑定轮次/日期/题号/账号。
- 六级学习队列按今日剩余目标计算，到期词超额由用户选择；弱项提示随实际模式顺序；基础词不再静默排除，支持手动加入。
- AI 批改改为配额原子预占 + 结果校验，失败/无效结果释放；SMTP 注册测试失败保留原邮箱验证策略；值守改为只读告警。
- 恢复边界：游客导入支持完整范围；合并前保存本机备份，账号面板可撤销并暂停自动同步；存储不足时不合并。
- 新增大学英语六级词汇（开源词表）与三模式学习/复习。
- 三个方向的计划按每日分钟安排今日词量、倒计时并按弱项调整模式顺序；六级词汇进度纳入备份和同步。

---

# Vocab IELTS · 1.2.5

- 在账号面板确认旧记录归属后合并，AI 提交前说明数据用途，同步写入附带云端版本号

---

# Vocab IELTS · 1.2.4

- 口语练习与模考可校对转写或输入英文回答，登录后提交 AI 估分。
- 参考分按文本连贯性、词汇和语法三项计算，不包含发音或实际语速。自评保留为可选项。
- 优化手机深色模式和题目提示布局，交卷前等待录音转写收尾。

---

# Vocab IELTS · 1.2.3

- 四级首页的四个操作按钮在手机上分两列显示，屏幕宽度不足 360 像素时改为单列，避免文字被截断。

---

# Vocab IELTS · 1.2.2

- 听写和拼写答错后安排 10 分钟复习，同一张词卡多次答错只记一次。
- 跨日后关闭旧词卡，避免误写新一天的学习记录。
- 退出账号时核对推送订阅，避免误关新订阅，并在退订失败时提示。

---

# Vocab IELTS · 1.2.1

- 游客与登录账号分开保存。请先核对记录归属，再使用备份恢复。旧版共享记录不会自动上传。
- 当天同一标签页刷新后可继续背词，闲置 90 秒暂停计时。
- 小测错词进入复习，保留不同设备的独立答题记录。
- 四级作文与翻译增加本机草稿，新模考离开页面后继续计时。六级可选抽查四级熟词。

---

# Vocab IELTS · 1.2.0

- 独立摸底与错题反馈，个性化目标与倒计时，六级四级熟词抽查偏好

---

# Vocab IELTS · 1.1.0

- 新增大学英语六级大区骨架：服务方向入口、导航、首页规划与建设路线；功能暂未开放

---

# Vocab IELTS · 1.0.1

- 四级答卷与复盘同步：答题卡/标记/未答提醒；模考错题自动进复盘、筛选与错题速练，答对即时移除

---

# Vocab IELTS · 1.0.0

- 四级功能完整版：新增 125 分钟全真模考、710 分参考估分、成绩归档与错题联动、统计/复盘接入

---

# Vocab IELTS · 0.45.1

- 雅思与四级共用安装入口，提供系统安装、手动指引和网址复制。

---

# Vocab IELTS · 0.45.0

- 增加每日访问频次、活跃用户统计与工作台汇总

---

# Vocab IELTS · 0.44.0

- 修复巡检缺陷：补 robots.txt/sitemap.xml；EdgeOne 增加 nosniff/SAMEORIGIN/Referrer-Policy/Permissions-Policy 安全响应头（保留麦克风）；新增 SEO 安全测试

---

# Vocab IELTS · 0.43.0

- 修复多设备同步整包覆盖：上传前合并云端；单词学习/收藏/模式字段级合并；补多设备回归测试

---

# Vocab IELTS · 0.42.0

- 手机自动更新：打开/回前台自动检查并切换新版本，不再要求用户确认；答题/模考/学习进行中自动延后刷新

---

# Vocab IELTS · 0.41.0

- 交友消息系统推送：新消息触发通知、显示发送者与预览、点击进入学习伙伴消息；推送文案与 SW 深链更新

---

# Vocab IELTS · 0.40.0

- 兼容性修复：randomUUID/Object.hasOwn/AbortSignal.timeout/dialog/通知权限旧 API；0.8.0 起旧数据归一化与损坏数据备份；新增兼容层测试

---

# Vocab IELTS · 0.39.0

- 补全四级冲刺复盘模块：自动错题本、薄弱项、考试倒计时、7天考前计划与云端同步；四级首页/导航/路线图更新

---

# Vocab IELTS · 0.38.0

- 四级内容扩充：6组完整听力音源、4篇阅读、4篇写作、4篇翻译；修复翻译入口与下一组练习；新增内容完整性测试

---

# Vocab IELTS · 0.37.0

- 四级词库/练习加载失败可重试；四级与雅思背词改为看词记忆/听发音拼词/看意思拼单词三模式，全部通过才算掌握；新词自动发音

---

# Vocab IELTS · 0.36.1

- 手机系统推送上线：未开启推送的登录用户打开应用自动显示一键开启引导；更新弹窗只展示当前版本内容；新增 push-reminders SQL/Edge Function/Cron 部署资产

---

# Vocab IELTS · 0.35.0

- 雅思/四级音频统一为共享模块；四级听力内置录音与回退；Service Worker 放行音频 Range 请求修复移动端播放；离开四级练习自动暂停；移动端音频测试更新

---

# Vocab IELTS · 0.34.0

- 四级听力改用内置录音并与雅思共用音频能力；iOS 长文朗读/取消/音色预热加固；雅思模考音频失败显示原生播放器与语音合成回退；移动端音频回退测试

---

# Vocab IELTS · 0.33.0

- 修复雅思背词卡重复朗读；四级词库/背词/题目/听力统一发音入口与失败恢复；聊天草稿/焦点/滚动/已读重试/多设备在线状态；新增 iPhone Safari 与 Android Chrome 移动端冒烟测试

---

# Vocab IELTS · 0.32.0

- 首页单一主行动与问候语；背词计时/小测组末衔接；手机端练习中心三入口与续做模考；作答区与题目集中；开场动画缩短与内容区短淡入；流体玻璃与移动端性能优化

---

# Vocab IELTS · 0.31.0

- 在线状态跨雅思/四级互通（显示在线模块与最近在线）；消息新增已读/未读回执；手机端新增考试模式切换；流体玻璃视觉与视图过渡；移动端渲染性能优化

---

# Vocab IELTS · 0.30.1

- 更新公告同步到四级首页；保持在线状态与朗读功能；补充 0.30.x 更新说明

---

# Vocab IELTS · 0.30.0

- 四级练习排版修复；题目/单词/听力接入雅思同款朗读音色；四级模式开放学习伙伴；新增在线状态（好友可见在线/最近在线）；首页新增版本更新公告

---

# Vocab IELTS · 0.29.0

- 大学英语四级分区补全：4,926 词开源词库学习/复习、原创听力阅读写作翻译练习、四级统计；词库与练习数据本地内置

---

# Vocab IELTS · 0.28.4

- 找回密码双通道：重写中文重置邮件（8 位验证码 + 品牌按钮 + 可复制链接），App 内支持「邮箱验证码 + 新密码」直接重置，绕过 QQ 邮箱链接点不动的问题

---

# Vocab IELTS · 0.28.3

- 找回密码：重写重置邮件模板（中文、品牌按钮+可复制链接到 ielts.games），客户端支持 token_hash 直接验证并打开设置新密码；修复 QQ 邮箱里链接点不动的问题

---

# Vocab IELTS · 0.28.2

- 支持开发页新增支付宝赞赏码（640×640 裁剪二维码），支持微信/支付宝双码并排；支付宝码已配置，微信码待补充

---

# Vocab IELTS · 0.28.0

- 新增学习伙伴/交友模块：学习名片、发现与好友申请、1:1 实时消息（未读/已读）、举报与屏蔽、交友守则；Supabase 独立数据表 + RLS；E2E 13/13

---

# Vocab IELTS · 0.27.0

- 真题与模考拆分：独立真题练习/单科模考/过往真题三个模块；新增真题完成度统计与「标记完成并归档」，归档支持科目筛选、查看详情、再做一遍、删除，数据云端同步

---

# Vocab IELTS · 0.26.1

- 备案完成：新增工信部 ICP 备案号页脚（陕ICP备2026037769号-1）与关于页备案信息；准备切换正式域名 ielts.games

---

# Vocab IELTS · 0.26.0

- 界面重设计：应用 apple-design-skill（Apple 设计系统/一致性/动效/可访问性）；首页与导航动线重构，新增复习快捷入口与统计回首页；浅色/深色主题统一

---

# Vocab IELTS · 0.25.0

- 新增首次使用新手教程（8 页引导：学习/单词库/真题/模考/AI 批改/同步安装），支持跳过与随时重看；E2E 覆盖

---

# Vocab IELTS · 0.24.0

- AI 批改增强：逐句纠错+原文高亮、AI 批改记录与趋势（学习统计）、口语模考语音转写并支持 AI 批改；AI 批改历史云端同步

---

# Vocab IELTS · 0.23.0

- 接入真实 AI 批改：写作/口语通过 Supabase Edge Function 调用 DeepSeek（Key 仅存服务端，登录+每日20次配额），练习与模考均可 AI 批改

---

# Vocab IELTS · 0.22.0

- 新增口语单科模考（录音+自评估分）、写作智能分析、隐私政策/用户协议/关于页、打赏支持页、每日提醒、录音清理、PWA 更新提示；14 套缺图写作题补重建示意图；事件上报表加防刷触发器；E2E 扩至 11 项

---

# Vocab IELTS · 0.21.0

- 账号与数据安全补强：忘记密码/重置密码、重发验证邮件、删除云端数据、版本号展示；听力缺答案题不再计分；client_events 长度约束与 30 天自动清理（pg_cron）；口语转写失败提示

---

# Vocab IELTS · 0.20.0

- 账户资料：登录后可设置昵称与头像（8 种预设渐变 + 上传照片压缩保存），页头实时显示，云端同步按 updatedAt 合并；登录/注册后自动引导设置昵称；E2E 增至 8 项

---

# Vocab IELTS · 0.19.0

- 新增 E2E 冒烟测试（7 项）；远程错误上报（Supabase client_events，匿名限流）；口语评分（录音+转写+四项自评）；实考真题随机换一题（含写作）

---

# Vocab IELTS · 0.18.1

- 修复实考真题模式看不到其他科目：新增实考模式独立科目筛选（全部/阅读/听力/写作/口语），默认显示全部 433 套

---

# Vocab IELTS · 0.18.0

- 大版本：实考真题新增口语 81 套并支持录音练习；模考改为从真题库随机组卷（阅读/听力/写作）；修复科目筛选；写作无图提示；题包与模考音频离线缓存；官方 Band 换算；诊断日志与 CSP

---

# Vocab IELTS · 0.17.3

- 错题分析新增原文跳转：点击「查看原文」弹出该篇原文窗口，自动滚动并高亮证据句；历史记录可查看原文片段

---

# Vocab IELTS · 0.17.2

- 模考页新增最近 3 次考试分析卡片：查看历史分析详情弹窗（错题解析/分篇正确率/题型统计）、一键重做；重做保留历史成绩

---

# Vocab IELTS · 0.17.1

- 模考分析报告增强：分篇正确率、距 6.0 还需答对题数、题干解析清理、选择题显示正确选项内容、判断题/匹配题关键词定位、报告内查看原文

---

# Vocab IELTS · 0.17.0

- 模考新增错题分析报告：逐题错因判断、原文定位、题型正确率、改进建议、模考历史记录；写作模考增加字数检查

---

# Vocab IELTS · 0.16.4

- Safari/Chrome 及安装版 PWA 音频适配：原声录音 source+playsinline+preload=metadata、失败重试/浏览器打开、微信内提示；模考音频补 playsinline

---

# Vocab IELTS · 0.16.3

- 听力新增原声录音播放（可调语速），语音合成作为备用，解决部分设备无声音问题

---

# Vocab IELTS · 0.16.2

- 听力新增语速调节（0.5×–2×，默认 0.9×），实考真题与模考听力共用并记住选择

---

# Vocab IELTS · 0.16.1

- 修复听力真题播放无反应：音频文本参数错误 + 朗读音色改为优先本地（避免在线音色无网络时静默失败）；增加朗读进度与失败提示

---

# Vocab IELTS · 0.16.0

- 实考真题新增听力 51 套、写作 80 套（含听力原文 TTS 分段朗读、写作 Task1 图表+Task2 题目）

---

# Vocab IELTS · 0.15.0

- 更换朗读音色：单词朗读自动选高质量音色并支持手动切换；模考听力改用神经音色重新合成；实考真题标注听说读写科目

---

# Vocab IELTS · 0.14.0

- 词库按需加载：高中/雅思词库拆分独立分包，首屏 JS 由 2.2MB 降至 114KB

---

# Vocab IELTS · 0.13.0

- 内置雅思词汇 4417 词（雅思基础/核心/进阶），合计词库 7817 词

---

# Vocab IELTS · 0.12.0

- 内置高中词汇词库 3228 词（高中核心/认知/基础三类），无需导入

---

# Vocab IELTS · 0.11.2

- 新增「高中词汇」分类：支持 CSV 导入该书词库，词卡显示分类标签

---

# Vocab IELTS · 0.11.1

- 修复实考真题导入入口：导入按钮移出折叠区，实考模式下置顶可见、一键导入 221 篇

---

# Vocab IELTS · 0.10.0

- 听说读写练习模块 + 内置 221 篇实考阅读真题（原文/题目/答案/出处标注）

---

# Vocab IELTS · 0.9.2（运维与基础设施）

## Supabase 迁移（悉尼 → 新加坡）
- 新建项目 `ggezeecxdzvzxsioylio`（ap-southeast-1），迁移表结构、函数、业务数据、账号与 identities。
- 登录验证通过；仓库 `supabase-config.js` 已指向新项目并重新打包。
- 旧项目 `akkvlckwieejmtoyxvdh`（悉尼）保留 7 天用于回滚，备份在 `ops-autopilot/backups/`。
- 迁移后所有用户需要重新登录一次（JWT 签发方变更，密码与学习进度不变）。

## 邮件服务（Resend）
- 使用 Resend 作为 SMTP：`smtp.resend.com:465`，发件人 `no-reply@ielts.games`。
- 域名 `ielts.games` 已完成 DKIM/SPF/MX/CNAME 认证（Resend 状态 verified）。
- 邮箱验证开关当前保持关闭：正式域名（ielts.games）因 ICP 备案未完成而无法绑定，确认邮件链接暂时不可用；`ops-autopilot` 会在站点可访问后自动开启邮箱验证。

## 运维后台
- `ops-autopilot` 完成：SMTP 配置、区域迁移、24h 健康看护（项目状态/Auth/SMTP/邮件域名/站点/证书/自动邮箱验证开关）。
- 新增 `tools/cdp.mjs`：通过 Chrome DevTools Protocol 操作控制台页面（本次用于 DNS 记录自动化）。

## 其他
- 0.9.1 部署包重新构建为 0.9.2（含新 Supabase 项目配置），EdgeOne 需重新上传。
- Brevo 账号已注册但因要求手机验证码暂未使用（保留备选）。

---

# Vocab IELTS · 0.9.1

- 修复账号注册/登录的错误提示：把 Supabase 英文错误翻译为中文，明确区分「注册邮件发送太频繁」「邮箱已注册」「邮箱未验证」「密码不符合要求」等情况。
- 注册遇到限流（Supabase 内置邮件服务 `over_email_send_rate_limit`）时不再只提示“注册失败”，而是提示稍后重试；该情况需要在 Supabase 侧关闭邮箱验证或配置自定义 SMTP。
- 补充上线前的邮件服务与 Site URL 配置检查项（见 RELEASE-CHECKLIST）。

---

# Vocab IELTS · 0.9.0

## 合并与统一

- 把 12-08 的每日小测、学习计时与运营后台，合入 0.8.1 的离线缓存与 EdgeOne 部署加固，形成唯一一份可继续开发的源码。
- 保留 0.8.1 的离线应用壳完整性校验、EdgeOne 临时预览识别、构建版本号注入和 `prepare-edgeone.sh` 部署脚本。
- 保留真实 Supabase 项目配置与本机优先、云端同步的既有数据结构和存储键（`vocab-ielts-data-v2`）。

## 新增功能

- 每日小测：完成当天词量目标并有一次至少 10 分钟的前台背词后解锁；共 15 题，优先复习昨日 5 词，支持中断后继续作答、完成后展示需要复习的单词。
- 学习专注计时：只累计页面在前台且窗口获得焦点的时间，会话数据写入 `sessions` 并参与云端合并。
- 运营后台（`?ops=1`）：今日注册失败、开始背词、完成十分钟练习、完成每日小测、同步失败的去重计数，以及最近 50 条错误；数据来自 `operations.sql` 创建的函数，仅管理员可读。
- 事件上报队列：本机排队、联网重试、超过 7 天自动丢弃，上报失败不影响学习。

## 体验与工程

- 移除 Google Fonts 外部依赖，改用系统字体栈（PingFang SC / 微软雅黑 / SF Pro），更适合国内网络与 PWA 首屏。
- Supabase SDK 改为同源托管（`public/vendor/supabase-js-2.120.0.js`），账号登录不再依赖 jsdelivr 运行时可用性。
- 手机端修复欢迎区横向溢出，压缩指标卡，重排「今日小测」位置并统一其入口与弹窗设计。
- 新增 1080px 中间断点适配，长文案换行更自然。
- 构建产物注入版本号和离线缓存哈希，便于更新与排查。

## 测试与边界

- 17 个自动化测试通过：学习引擎、答案归一化、词库数据质量、小测题目池、专注计时、离线缓存完整性、EdgeOne 预览页不污染缓存。
- 账号与云端同步的跨设备联调仍需要真实账号与两台设备；本版本未做真机安装验收。
- 正式发布仍需执行 `operations.sql`（若尚未执行）并在 Supabase 中设置管理员，才能看到运营后台。

---

# Vocab IELTS · 0.8.1

- 优化首页、词库和复习列表的渲染；搜索支持中文输入组合并减少重复计算。
- 改善手机、横屏和平板布局；正式安装入口与 EdgeOne 临时预览分开。
- 将 Supabase SDK 移出首屏关键路径；保留原配置和存储结构。
- 离线缓存先验证一套完整的 HTML/CSS/JS，拒绝把预览错误页面当成首页缓存。

---

# Vocab IELTS · 0.8 — Release notes

## Round 1 — Stability and learning correctness
- Extracted date, answer-normalisation, spaced-review and custom-word merge logic into a deterministic module.
- Fixed typed-answer flow so an incorrect attempt is not immediately counted as a failed review and then counted again on success.
- Added a three-attempt limit; one study card produces one review event.
- Replaced locale-dependent date keys with local calendar date formatting.
- Added timestamp-aware custom vocabulary merge and deletion tombstones for cloud reconciliation.
- Escaped user-created vocabulary in recent-learning HTML and guarded local-storage quota failures.
- Added automated unit tests.

## Round 2 — Vocabulary learning content
- Expanded the built-in learning list from 73 to 172 terms.
- Added 99 topic-focused entries across environment, education, society, technology, health and economy.
- Added Chinese meanings, example sentences, difficulty labels, synonyms and collocations for new entries.
- Added a machine-readable vocabulary catalog and data-quality tests.
- The 172 terms are an initial editorial set, not a completed 5,000-term corpus or an official IELTS list.

## Round 3 — Account and cloud-sync hardening
- Preserved local-first learning when offline.
- Serialized cloud writes and added reconnect retry.
- Improved custom-word conflict resolution with timestamps and deletion tombstones.
- Strengthened the Supabase JSONB schema and RLS policies.
- Live cross-device verification still requires the owner's Supabase project URL/key and account.

## Round 4 — PWA and mobile delivery
- Added standard 192px/512px and maskable app icons plus an Apple touch icon.
- Added iOS install metadata and an install control for supported browsers.
- Updated service worker to use same-origin-only caching and network-first navigation fallback.
- Added safe-area handling and mobile tap-target refinements.
- Added Vite relative-base configuration for static hosting under a subpath.
- Real-device install and offline acceptance still need HTTPS deployment and testing on the target phones.
