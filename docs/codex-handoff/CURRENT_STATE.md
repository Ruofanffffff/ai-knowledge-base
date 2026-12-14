# 当前状态、风险与待办

> 快照时间：2026-12-14。仓库在持续变化，以代码与 `git log` 为准。

> 分工：**Codex 只做前后端代码优化**；鸿蒙构建/签名、APK 打包、推送与部署由主助手执行。

## 1. 代码同步现状（2026-12-14 迁移后更新）

- 本轮 UI 重塑与交接文档**已提交并推送**，GitHub `KnowlegeGraghpy` 最新提交为 `3c88624`：
  `607446b`（首页星环、玻璃底栏、设计令牌、安全区）、`0b2e67c`（清理安卓旧启动图/图标记录 + 鸿蒙 ohpm 锁文件）、
  `8e6d7f5`（Codex 交接文档 + UI 设计稿）、`3c88624`（文档状态同步）。从 GitHub 直接 clone 即包含最新星环首页。
- **本机主工作区已迁出 iCloud**：`/Users/ruofanfeng/dev/trae_projects`（非 iCloud、纯 ASCII 路径）。
  本地 `.git` 已重建完整：分支 `KnowlegeGraghpy`、`HEAD=3c88624`、全历史对象齐全、`git status` 干净
  （仅 `docs/shisi-codex-handoff-2026-12-14.zip` 未跟踪）；仓库本地配置了 `diff.ignoreSubmodules=all`
  （历史 `mobile/` 是嵌套 git 仓库/子模块，避免 status 递归报错）。
- 迁移说明：旧 iCloud 目录 `~/Documents/trae_projects` 仅作备份保留。迁移时约 145,243 个云端占位（dataless）文件未复制
  （约 777MB，主要是旧 `node_modules`、旧版目录、旧 `.git`、`uploads/` 的 1608 个文件等）；仓库跟踪文件缺的 249 个已全部恢复
  （116 个来自本地对象库，132 个从 GitHub 补齐），`.tools` 的 `jvm.cfg` 已从旧目录取回（JDK 17 可用）。
  后端根 `node_modules` 已重装（`npm ci --ignore-scripts` + `npm rebuild sqlite3 bcrypt` + `prisma generate`），
  `node server.js` 启动冒烟通过（`/api/health` 200）；`ffmpeg-static` 的二进制受 GitHub 下载受限未就绪，
  需要时设 `FFMPEG_BIN` 指向系统 ffmpeg。前端 `npm run build` 在非 iCloud 下约 12 秒通过。
  如需旧 `uploads/` 等云端占位内容，请从旧 iCloud 目录取；确认无用前不要删除旧目录。
- 不要提交的杂项：`docs/shisi-codex-handoff-2026-12-14.zip`（旧版交接压缩包）；
  历史杂项 `server 2.js`、`services/shortVideo/shortVideoWorker 2.js` 未迁移过来。
- 提交前仍须逐项检查 `git diff --cached --name-only`，禁止 `git add -A`。

## 2. 本轮 UI 重塑（2026-12-14）完成度

已获批 demo：`docs/ui-demo/2026-12-14-redesign/index.html`（另有 `preview*.png` 预览）。

已完成并验证：
- 设计令牌：`src/styles/theme.css` 新增 `--ink/--ink-2/--ink-3/--accent/--accent-soft/--amber/--hair/--surface*`，
  明暗两套；`--hi-page-bg` 暖纸渐变；导航令牌 `--dt-nav-*`。
- 满屏/安全区：`100dvh`、`viewport-fit=cover`、`env(safe-area-inset-*)`，Android 无安全区时的 34px 兜底；
  `RootLayout.tsx` 同步 `theme-color` 与页面底色。
- 底栏重写：`src/app/components/BottomNav.tsx` — 4 tab（拾思/思库/思链/我的）、玻璃胶囊、motion 活动态、
  可选思圈 tab 与未读角标；移除旧"捕捉"麦克风。
- 首页重写：`src/app/pages/ShisiHome.tsx` + `src/styles/home.css` — 星环语音球（halo/sweep/sonar/HUD/saturn/
  rays/lattice/dots/wave/orbit）、8 个漂浮入口（百分比极角定位 + `chipFloat` 圆轨漂移 + 左侧 `max(12.3%, 60px)`
  小屏防裁切）、链接解析弹层、扫码弹层、语音开关状态机（结束后写 inbox）、暗色覆盖。
- 验证：`npm run build` 通过；360×780 下明/暗主题截图确认；链接/扫码弹层、胶囊跳转、语音开关均人工验证。

未完成（建议 Codex 首批任务见第 5 节）：
- 登录页仍为旧版：仍有「登录 / 注册」顶部 tab（用户明确要求去掉）、微信/支付宝为文字块而非真实 logo。
- 思库、思链、我的等页面未按新设计语言统一。
- 外观页底色选择（暖纸/冷灰/纯白/自定义/动态）未实现。

## 3. 安全警示（优先处理，全部需要用户确认后再动）

1. **安卓签名口令硬编码**：`Note-taking app frontend（V2.0）/android/app/build.gradle` 的 `signingConfigs.release`
   明文写了 storePassword / keyPassword / keyAlias，并已随仓库历史存在。
   → 建议迁移到 `local.properties`（gitignore）或环境变量；若仓库曾公开，视为口令已泄露，更换口令/keystore 需用户决策
   （更换 keystore 会导致无法覆盖安装升级）。
2. **鸿蒙签名文件**：`shisi-harmony/.sign/` 已被 `shisi-harmony/.gitignore` 忽略，已核实不在当前版本库及历史提交中（2026-12-14）。
   该目录含证书绝对路径与加密口令，**永远不要提交**；修改 `.gitignore` 时注意保持 `.sign/` 忽略规则。
3. `.env` / `.env.*` / `*.keystore` 已在 `.gitignore`；提交前逐项检查 `git diff --cached --name-only`。
4. 服务器 root SSH、第三方 API Key、Authen 密钥：只从用户处获取，不写入代码、文档、日志、截图。

## 4. 已知问题 / 技术债

| 问题 | 说明 | 建议 |
| --- | --- | --- |
| 生产 API 明文 HTTP | 鸿蒙直接打 `http://120.26.35.225:3000/api`；Web 走同源 | 上 HTTPS（证书 + Nginx 443 + 前端 baseURL 切换） |
| 安卓状态栏/白边 | WebView `overlaysWebView` 相关配置已开，但部分机型仍有白条，需要原生状态栏/启动屏联调 | 真机复现后调 `MainActivity` / styles |
| 下载页旧包堆积 | 服务器 `downloads/` 保留历史 APK | 定期清理，保留最近 2–3 个 |
| 数据页无法离线验收 | 后端不跑时 `/siku`、`/inbox` 等 401 跳 `/auth`，看不出视觉回归 | 本机把后端跑起来再验收 |
| 语音真机验证 | 鸿蒙离线识别真机出字未完全回证；无麦克风环境只会状态回弹 | 华为真机现场说话验证 |
| 抖音收藏同步 v1 | CLI 解析/去重/worker 复用方案有遗留 | 按需求继续，注意 CLI 只能读本人账号 |
| 历史目录混杂 | `client/`、`android/`、`mobile/`、`ios/`、`electron/`、`shisi_flutter/`、`Note-taking app frontend (V1.1)` 多为历史或实验 | 未经用户同意不要删除/重构 |
| `server.js` 体积大 | 单文件 ~5k 行，路由仍有集中挂载 | 渐进拆分，不在优化项目时顺手大改 |
| `.env` 的 `DATABASE_URL` 是 PostgreSQL 示例 | `prisma/schema.prisma` 硬编码 SQLite（`data/knowledge_graph.db`），用户库为 `data/users.db`（`database/initUserDB.js`） | 不要把 `DATABASE_URL` 当作真实数据库地址去启动 PG；如需清理先与主助手确认 |

## 5. 建议 Codex 首批任务（按优先级）

1. **建立可复现基线**：fresh clone → 前后端跑通 → `npm run build` → 360×780 自测首页明暗。
2. **登录页重做**（按 demo）：去掉登录/注册 tab；微信/支付宝真实 logo；底部一行注册小字；主题与新首页一致。
3. **思库 / 思链 / 我的视觉统一**：沿用 `theme.css` 令牌与玻璃底栏，不改变业务逻辑。
4. **外观页**：底色选择（暖纸/冷灰/纯白/自定义/动态），持久化到 localStorage 并驱动 `--hi-page-bg`。
5. **性能优化**：路由级懒加载已有，继续检查首屏动画开销（首页 SVG/动画层在低端机的帧率）。

以下由**主助手**负责，不列入 Codex 任务：
- 安全清理：安卓签名口令外置到 `local.properties`（`shisi-harmony/.sign/` 已确认不在版本库，仅保持忽略规则）。
- 鸿蒙 Web 资源同步、HAP 构建与签名、真机安装。
- 安卓 APK 打包与上传、git 推送、服务器部署/回滚。
- 安卓/鸿蒙真机回归（满屏、安全区、状态栏、语音）。

## 6. 测试现状

- 后端：`services/`、`routes/` 下大量 `*.test.js`（jest，含 property-based 测试），跑全量前先确认测试库配置。
- 前端：无单测；以 `npm run build` + 移动视口人工验收为主。
- 无头浏览器验收可用 Chrome DevTools MCP：`emulate viewport 390x844x3,mobile,touch`，暗色通过
  `localStorage.setItem('hibrain_theme','dark')` 后刷新（ThemeContext 默认 light）。
