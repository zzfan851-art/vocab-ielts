# Vocab IELTS 0.10.0 — 雅思词汇学习 PWA

部署到 EdgeOne 前请阅读 [先读我：保留现有云同步设置](./先读我-EdgeOne%20部署.md)。

一个手机优先、支持桌面浏览器、可安装到主屏幕的雅思词汇学习应用。

## 当前版本功能
- Apple 官网风格的简洁界面，浅色默认并支持深色模式
- 手机、平板、桌面自适应；适配 iOS 安全区域
- 今日学习目标、连续学习天数、学习统计和到期复习
- 三种学习模式：看词记义、看义拼词、听音拼词
- 每日小测：完成当天词量和一次至少 10 分钟的前台背词后解锁，15 题，支持断点续答与错题回顾
- 学习专注计时：只统计页面在前台的有效学习时间
- 浏览器语音朗读（发音取决于设备可用语音）
- 单词搜索、主题/状态/难度筛选、筛选后直接练习
- 自定义词本、编辑/删除、CSV 导入导出、JSON 备份恢复
- 172 个精选主题词条，含中文释义、例句；新增词条含同义表达和常见搭配
- 本机优先保存；真实 Supabase 项目已配置，支持账号与多设备云端同步
- PWA manifest、安装按钮、iOS 添加到主屏幕指引和离线应用壳缓存
- 运营后台（`?ops=1`）：按天统计注册失败、学习开始/完成、小测完成、同步失败，需管理员账号



## 内置高中词汇（0.12.0 起）

App 内置《高中英语词汇词根+联想记忆法（乱序版）》的词汇，去重后共 **3206 词**，按原书章节分为三个主题：

| 主题筛选 | 数量 | 来源章节 |
|---|---|---|
| 高中核心 | 1409 | 核心单词 Word List 1–40 |
| 高中认知 | 736 | 认知词 |
| 高中基础 | 1061 | 简单单词 |

- 每词含音标、词性、中文释义；约一半词带英文例句
- 无需导入，App 打开即可在「单词库 → 主题」里筛选学习
- 另附拆分 CSV（`资料/` 目录）用于导入到其他设备或备份


## 内置雅思词汇（0.13.0 起）

App 内置雅思词汇 **4417 词**（与既有词库去重后），按 CEFR 难度分为三个主题：

| 主题筛选 | 数量 | CEFR |
|---|---|---|
| 雅思基础 | 429 | A1–A2 |
| 雅思核心 | 2158 | B1–B2 |
| 雅思进阶 | 1830 | C1–C2 |

- 每词含英式音标、词性、中文释义、英文例句；部分含同义词、常见搭配
- 词库合计 **7795 词**（172 雅思精选 + 3206 高中词汇 + 4417 雅思词汇）
- 词库按需加载：首屏只加载基础词与界面（主 JS 约 114KB，gzip 39KB），高中/雅思词库在空闲时或打开「单词库/复习」时懒加载（两个独立分包），并会被 Service Worker 缓存供离线使用
- **数据来源与署名**：雅思词库数据来自 [Word Atlas](https://github.com/designfuchen/word-atlas) contributors，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可，本项目对其做了字段整理与改编（去重、分类、格式转换）。高中词库整理自《高中英语词汇词根+联想记忆法（乱序版）》。


### 朗读与模考音色（0.15.0 起）

- 单词/例句朗读：自动优先选择高质量英式/美式音色（Google UK English Female、Samantha、Daniel 等），可在「单词库」右上角「朗读音色」里手动切换，选择会保存在本机。
- 模考听力音频：4 段录音改用神经网络音色重新合成（英音 Sonia / 美音 Aria / 英音 Ryan / 美音 Guy），替换原先的机械音。
- 实考真题：篇目列表与练习页会标注科目（如「阅读 · 实考 2026-10 T1 P2」），数据里也带 `skill` 字段，便于以后接入听力/口语/写作题包。

## 听说读写练习模块（0.10.0 起）

App 底部/侧边导航新增「听说读写」模块，与背词共用账号与本地数据（`vocab-ielts-data-v2` 的 `examEntries` 会随云同步）。

- **剑桥真题模式**：按「剑 7–20 × Test 1–4 × 听/说/读/写」组织；支持导入自己的题包（JSON 清单 + TXT/PDF/音频附件），内容存本机 IndexedDB（`vocab-ielts-exams`）。
- **实考真题模式**：内置 221 篇近期雅思阅读真题（含原文、题目、参考答案与「实考 2026-10 T1 P2」出处标注），点「导入内置实考阅读真题（242 篇）」一次导入；数据来自本地 IELTS Atlas 题库（ZYZ Reading Walks 整理的考场回忆，仅个人学习使用，公开发布前请评估题源版权）。
- 两种模式共享：译文/批注/作答/字数统计/朗读，录音仅听/说科目保存在本机。

题包模板可在导入区点「下载题包模板」获取；题包格式见 `exam-library.js` 的 `validatePack`。

## 基础设施现状（2026-12-09）

- 数据库：Supabase 新加坡项目 `ggezeecxdzvzxsioylio`（旧悉尼项目保留回滚，见 `ops-autopilot/`）。
- 网站：EdgeOne Makers 项目 `ielts`（预览/默认域名均带 3 小时访问校验；正式域名 `ielts.games` 需 ICP 备案通过后才能绑定）。
- 邮件：Resend（`smtp.resend.com`），发件域名 `ielts.games` 已验证；邮箱验证在正式域名上线前保持关闭。
- 值守：`ops-autopilot/`（SMTP 配置、迁移、24h 看护、异常邮件告警）。

## 本地开发

需要 Node.js 18 或更高版本。

```bash
npm install
npm run dev
```

打开 Vite 输出的本地地址，通常为 `http://localhost:5173`。

运行自动化测试：

```bash
npm test
```

生产构建（注入版本号并计算离线缓存哈希）：

```bash
npm run build
npm run preview
```

## 手机上安装

1. 将构建产物部署到 HTTPS 静态托管（本项目的目标是腾讯云 EdgeOne）。
2. iPhone：使用 Safari 打开网站 → 分享 → 添加到主屏幕。
3. Android：使用 Chrome 打开网站 → 安装应用 / 添加到主屏幕。
4. 应用启动后可离线打开已缓存的应用界面；首次加载和云同步仍需要网络。



### GitHub 自动部署（已接入）

代码仓库：`git@github.com:zzfan851-art/vocab-ielts.git`（当前为公开仓库，可在 GitHub 设置里改为私有）。

EdgeOne Makers 已关联该仓库，生产环境跟踪 `main` 分支并开启自动部署，构建配置：

| 项 | 值 |
|---|---|
| 框架预设 | Vite |
| 根目录 | `./` |
| 输出目录 | `dist` |
| 安装命令 | `npm install` |
| 编译命令 | `npm run build` |
| Node | 22.11 |

所以日常更新变成：

```bash
# 改代码后
npm run release -- 0.9.3 "更新说明"   # 升版本号 + 测试 + 本地构建验证
git add -A && git commit -m "0.9.3: 更新说明"
git push                                # 推送后 EdgeOne 自动构建并部署（无需上传 zip）
```

> 推送即部署；在 EdgeOne「构建部署」里可看每次构建状态，失败可回退到上一个部署。
> 仓库若改为私有：首次构建可能需要在 EdgeOne 设置里解除关联并重新授权 GitHub，确保 OAuth 授权包含私有仓库读取权限。

## 版本更新流程（域名上线后）

日常更新只需要一条命令（改完代码、准备发新版时）：

```bash
# 自动 patch +1（0.9.2 -> 0.9.3），也可以显式指定版本号
npm run release -- 0.9.3 "这次更新了什么"
# 只想看会改哪些文件、不实际发版：
npm run release:dry -- 0.9.3 "试运行"
```

脚本会自动完成：版本号同步（package.json / sw.js / 部署脚本 / 文档）→ 跑测试 → 构建 → 生成
`Vocab-IELTS-<版本>-EdgeOne.zip` 和 `-Source.zip`。

然后：

1. EdgeOne Makers → 项目 `ielts` → 构建部署 → 新建部署（**生产**环境）→ 上传新的 `-EdgeOne.zip`；
2. 打开正式域名刷新一次，确认页面正常（PWA 的 Service Worker 缓存带版本哈希，会自动换新）；
3. 需要回滚时：EdgeOne 部署列表回退到上一个部署；本地也保留着历史 zip。

> 如果这次改动了数据库结构：先在 Supabase SQL Editor 执行对应的 `*.sql`（或在 `ops-autopilot` 里用 PAT 执行），再发版。

可选（更省事）：把仓库接到 GitHub，EdgeOne Makers 关联该仓库后，push 即可自动构建部署，连上传都省掉。

### 域名首次上线（只做一次）

1. ICP 备案通过后，在 EdgeOne Makers「域名管理」添加 `ielts.games`，按提示到腾讯云 DNS 添加 CNAME；
2. EdgeOne 自动签发 HTTPS 证书，确认 `https://ielts.games` 可访问；
3. 修改 `ops-autopilot/.env`：`WATCH_SITE=1`，然后重启值守服务：
   `launchctl kickstart -k gui/$(id -u)/com.vocabielts.ops`
   （服务会在站点可访问时**自动开启邮箱验证**）
4. 在网站页脚加上 ICP 备案号（链接到 beian.miit.gov.cn），这是合规要求；
5. 到 Supabase → Authentication → URL Configuration 确认 Site URL / Redirect URLs 是 `https://ielts.games`（迁移时已写入）。

## Supabase 云端同步配置

1. 项目已创建 Supabase 项目，并在 `supabase-config.js` 中填入公开的 Project URL 与 anon/publishable key。
2. 在 SQL Editor 执行 `supabase-schema.sql`（用户状态表与 RLS）。
3. 运营后台还需要执行 `operations.sql`，并把管理员账号的 `user_id` 插入 `vocab_ops.admins`。
4. 只允许使用 anon/public key；严禁将 `service_role` key 放入前端。
5. 在 Authentication 设置邮件验证和允许的站点 URL。
6. 部署到 HTTPS 后，通过「登录 / 同步」注册账号。

Supabase SDK 以同源文件方式懒加载（`public/vendor/supabase-js-2.120.0.js`），只有打开账号面板或需要同步时才加载，不阻塞首屏；升级 SDK 时替换该文件并同步修改 `app.js` 中的文件名。

云端同步使用 `user_state` 单行 JSONB 用户状态，并启用 RLS，用户只能读写自己的记录。

## 运营后台

- 打开 `https://你的域名/?ops=1`，登录管理员账号后，在账号面板点击「运营后台」。
- 指标包括：注册失败、开始背词、完成十分钟练习、完成每日小测的事件数（登录按账号去重，未登录按浏览器去重），以及最近 50 条错误。
- 事件上报失败不会影响学习，队列保存在本机并在联网后重试。

## 词库说明

当前内置 172 个主题词条，作为首批可用词库。词条包含中文释义和例句，新增词条还包含同义表达与常见搭配。难度标签是学习辅助分级，不代表 IELTS 官方等级或官方词频排名。

**5000 词正式词库尚未完成。** 后续应基于合法授权的词典/词频资料逐批校对音标、词性、释义、例句和同义词，不以自动生成的重复词条凑数。

## 重要边界

- 云端同步的真实跨设备联调仍需在两个真机设备上完成。
- 当前语音使用浏览器内置 TTS，英式/美式语音质量由设备和浏览器决定。
- PWA 已补齐安装资源与缓存策略，但仍需在真实 iPhone、Android 和 HTTPS 域名上做最终安装/离线验收。
- 本版本是 Beta 候选，不等同于已经通过 App Store / Google Play 审核的原生应用。
