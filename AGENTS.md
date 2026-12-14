# AGENTS.md — 拾思仓库工作规则（给 Codex）

> 本文件已复制到仓库根目录 `AGENTS.md`（Codex 会自动读取）；修改时请同步两处。
> 详细背景见 `docs/codex-handoff/`（README / ENVIRONMENT / DEPLOYMENT / CURRENT_STATE）。

## 项目速览

- 产品：拾思，AI 知识管理 App（先记录，后整理成知识）。
- 主前端：`Note-taking app frontend（V2.0）`（React 18 + Vite 6 + TS + Tailwind 4）。
- 后端：仓库根 `server.js`（Express，端口 3000），路由 `routes/`，服务 `services/`，Prisma + SQLite。
- 生产静态目录：仓库根 `client/dist`（由 V2.0 的 `dist` 覆盖；`client/` 源码是旧版，不要改它做新功能）。
- 鸿蒙：`shisi-harmony/`（ArkWeb，必须纯 ASCII 路径，单文件 HTML + hash 路由）。

## 职责边界（重要）

- 你（Codex）**只负责前后端代码优化**：`Note-taking app frontend（V2.0）` 前端 + 仓库根后端。
- 鸿蒙（`shisi-harmony/`、Web 资源同步、HAP 构建与签名）、安卓 APK 打包、git 推送、服务器部署与回滚
  **一律由主助手执行**。你完成代码与本地构建验证后，输出变更清单和验证结果即可。
- 不要修改 `shisi-harmony/` 整个目录，不执行 `npm run build:harmony`、`gradlew`、`hvigorw`、`git push`、`scp`、`pm2`。

## 分支与提交

- 工作分支：`KnowlegeGraghpy`（拼写就是如此）。禁止 force push，禁止推到 `main`。
- 只提交与任务相关的文件；**禁止** `git add -A`。提交前检查 `git diff --cached --name-only`。
- 提交信息用中文，说明"为什么"，风格参考 `git log`：`fix: 鸿蒙 401 跳转改用 hash 路由，修复思库白屏`。

## 安全红线（任何情况下不得违反）

- 不读取、输出、复制任何密钥值：`.env`、`*.keystore`、`shisi-harmony/.sign/`、SSH/PM2/SCP 凭据、第三方 API Key。
- 不修改 `.env*`、`*.keystore`、`shisi-harmony/`；不把 secret 写入代码、文档、注释、日志。
- `shisi-harmony/.sign/` 已被 `shisi-harmony/.gitignore` 忽略，已核实不在版本库及历史中（2026-12-14），永远不要提交，也不要改忽略规则。
- 不执行破坏性 git（`reset --hard`、`clean -f`、强推）；不打包、不推送、不部署。

## 构建与自检（完成前必须做）

```bash
cd "Note-taking app frontend（V2.0）"
npm run build          # 必须通过
```

- UI 改动要在移动视口（360×780 或 390×844）自测**明暗两套主题**、安全区、弹层。
- 后端改动确认 `node server.js` 能启动；有相关测试则运行对应 jest 用例。

## 设计与 UI 约定

- 设计语言：简洁、类 iOS、有高级感，不花哨。暖纸底 `#F4F2EC`、强调色 `#5B5BD6`。
- 令牌集中在 `src/styles/theme.css`；首页样式在 `src/styles/home.css`（全部 scoped 到 `.shisi-home`）；
  新页面优先复用令牌，不要引入新的散落色值。
- 已获批设计稿：`docs/ui-demo/2026-12-14-redesign/index.html`，实现以它为准。
- 底栏固定 4 项：拾思 / 思库 / 思链 / 我的（思圈可选插入）。
- 文案用中文；不要加多余装饰性 emoji。

## 路由与多端

- 路由表 `src/app/routes.ts`；`VITE_TARGET=harmony` 时自动使用 hash 路由，新增跳转不要写死 `window.location.href`。
- 401 统一由 `services/api.ts` 处理（path 路由 → `/auth`，hash 路由 → `#/auth`）。
- 语音 provider 判定链在 `services/speechService.ts`：环境变量 → URL → localStorage → 平台默认；
  鸿蒙原生桥 `window.shisiHarmony` 优先，不要硬编码 `cloud_streaming`。

## 发布（主助手执行，Codex 只需了解）

1. 打 APK（`android/dist_app/shisi-x.y.z.apk`，versionCode 递增）
2. push `KnowlegeGraghpy`
3. `cd "Note-taking app frontend（V2.0）/android/dist_app" && scp shisi-x.y.z.apk root@120.26.35.225:/root/ai-knowledge-base/downloads/`
4. 服务器：`git pull` → 根目录 `npm install` → V2.0 目录 `npm install && npm run build` → 覆盖 `client/dist` → `pm2 restart all`

完整命令与回滚见 `docs/codex-handoff/DEPLOYMENT.md`。

## 禁止事项

- 删除/重命名历史目录（`client/`、`android/`、`mobile/`、`ios/`、`electron/`、`shisi_flutter/`、`V1.1`）。
- 修改 `shisi-harmony/`，或执行 APK/HAP 打包、`git push`、`scp`、服务器/PM2 操作。
- 在服务器上改源码或 commit。
- 把 `client/dist` 的前端构建产物提交进 git（除非仓库现状如此）。
- 声称"已验证"而没实际运行构建或截图。
