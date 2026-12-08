# Vocab IELTS 0.8 — 雅思词汇学习 PWA

一个手机优先、支持桌面浏览器、可安装到主屏幕的雅思词汇学习应用。

## 当前版本功能
- Apple 官网风格的简洁界面，浅色默认并支持深色模式
- 手机、平板、桌面自适应；适配 iOS 安全区域
- 今日学习目标、连续学习天数、学习统计和到期复习
- 三种学习模式：看词记义、看义拼词、听音拼词
- 浏览器语音朗读（发音取决于设备可用语音）
- 单词搜索、主题/状态/难度筛选、筛选后直接练习
- 自定义词本、编辑/删除、CSV 导入导出、JSON 备份恢复
- 172 个精选主题词条，含中文释义、例句；新增词条含同义表达和常见搭配
- 本机优先保存；配置 Supabase 后支持账号与云端同步
- PWA manifest、安装按钮、iOS 添加到主屏幕指引和离线应用壳缓存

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

生产构建：

```bash
npm run build
npm run preview
```

## 手机上安装

1. 将构建产物部署到 HTTPS 静态托管（Vercel、Netlify 等）。
2. iPhone：使用 Safari 打开网站 → 分享 → 添加到主屏幕。
3. Android：使用 Chrome 打开网站 → 安装应用 / 添加到主屏幕。
4. 应用启动后可离线打开已缓存的应用界面；首次加载和云同步仍需要网络。

## Supabase 云端同步配置

1. 创建 Supabase 项目。
2. 在 SQL Editor 执行 `supabase-schema.sql`。
3. 打开 `supabase-config.js`，填入 Project URL 和 anon/public key。
4. 只允许使用 anon/public key；严禁将 `service_role` key 放入前端。
5. 在 Authentication 设置邮件验证和允许的站点 URL。
6. 部署到 HTTPS 后，通过「登录 / 同步」注册账号。

云端同步使用 `user_state` 单行 JSONB 用户状态，并启用 RLS，用户只能读写自己的记录。同步需要真实 Supabase 项目和有效凭据；本项目包不包含任何密钥。

## 词库说明

当前内置 172 个主题词条，作为首批可用词库。词条包含中文释义和例句，新增词条还包含同义表达与常见搭配。难度标签是学习辅助分级，不代表 IELTS 官方等级或官方词频排名。

**5000 词正式词库尚未完成。** 后续应基于合法授权的词典/词频资料逐批校对音标、词性、释义、例句和同义词，不以自动生成的重复词条凑数。

## 重要边界

- 云端同步未能在没有用户 Supabase 项目凭据的情况下进行真实账户联调。
- 当前语音使用浏览器内置 TTS，英式/美式语音质量由设备和浏览器决定。
- PWA 已补齐安装资源与缓存策略，但仍需在真实 iPhone、Android 和 HTTPS 域名上做最终安装/离线验收。
- 本版本是 Beta 候选，不等同于已经通过 App Store / Google Play 审核的原生应用。
