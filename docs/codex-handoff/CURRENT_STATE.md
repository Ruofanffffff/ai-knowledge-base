# 当前状态、风险与待办

> 快照时间：2026-12-14。仓库在持续变化，以代码与 `git log` 为准。

> 分工：**Codex 只做前后端代码优化**；鸿蒙构建/签名、APK 打包、推送与部署由主助手执行。

## 1. 未提交 / 未推送现状（重要）

- 工作区里有**大量未提交变更**，其中包含本轮 UI 重塑（首页、底栏、设计令牌）以及若干历史模块删除/移动
  （如 `services/ritualService`、`thoughtMemoryService`、`inspirationService` 等文件在状态中显示为删除，需以实际磁盘与路由挂载为准）。
- 因 `.sign/sign-config.json5` 等敏感文件处于暂存状态，**不要直接 `git commit -a` 或 `git add -A`**。
- 用户本机 `.git` 受 iCloud 影响曾损坏，`git status/log` 可能卡住。接手时重新 clone；本地未推送的 UI 改动
  需要用户决定：先在你的机器上人工提交并推送，或把本工作区作为起点（本包不负责搬运未提交 diff）。
- 因此：**从 GitHub clone 出来的版本不一定包含最新星环首页**。判断方法：看
  `src/styles/home.css` 是否存在、`BottomNav.tsx` 是否 4 个 tab、`ShisiHome.tsx` 是否星环实现。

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
2. **鸿蒙签名文件被暂存**：本机索引中 `shisi-harmony/.sign/sign-config.json5` 显示为已添加（`AM`）。
   该文件含证书绝对路径与加密口令，**绝不能提交**。推送前执行：
   ```bash
   git rm --cached shisi-harmony/.sign/sign-config.json5
   # 确认 .gitignore 已包含 .sign/（缺失则补上）
   ```
   并检查远程历史是否已存在该文件；如已泄露，需在 AGC 侧重新生成签名。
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

## 5. 建议 Codex 首批任务（按优先级）

1. **建立可复现基线**：fresh clone → 前后端跑通 → `npm run build` → 360×780 自测首页明暗。
2. **登录页重做**（按 demo）：去掉登录/注册 tab；微信/支付宝真实 logo；底部一行注册小字；主题与新首页一致。
3. **思库 / 思链 / 我的视觉统一**：沿用 `theme.css` 令牌与玻璃底栏，不改变业务逻辑。
4. **外观页**：底色选择（暖纸/冷灰/纯白/自定义/动态），持久化到 localStorage 并驱动 `--hi-page-bg`。
5. **性能优化**：路由级懒加载已有，继续检查首屏动画开销（首页 SVG/动画层在低端机的帧率）。

以下由**主助手**负责，不列入 Codex 任务：
- 安全清理：`shisi-harmony/.sign` 暂存移除、安卓签名口令外置到 `local.properties`。
- 鸿蒙 Web 资源同步、HAP 构建与签名、真机安装。
- 安卓 APK 打包与上传、git 推送、服务器部署/回滚。
- 安卓/鸿蒙真机回归（满屏、安全区、状态栏、语音）。

## 6. 测试现状

- 后端：`services/`、`routes/` 下大量 `*.test.js`（jest，含 property-based 测试），跑全量前先确认测试库配置。
- 前端：无单测；以 `npm run build` + 移动视口人工验收为主。
- 无头浏览器验收可用 Chrome DevTools MCP：`emulate viewport 390x844x3,mobile,touch`，暗色通过
  `localStorage.setItem('hibrain_theme','dark')` 后刷新（ThemeContext 默认 light）。
