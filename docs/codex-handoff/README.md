# 拾思（Shisi）项目交接包

> 面向接手的工程师 / Codex 编码代理。最后更新：2026-12-14。
> 本包只记录**事实与操作手册**，不包含任何密钥、口令、token 值。所需 secret 一律见 [ENVIRONMENT.md](./ENVIRONMENT.md) 的变量清单，从用户本地 `.env` 或服务器 `/root/ai-knowledge-base/.env` 获取。

## 0. 阅读顺序

| 文件 | 内容 |
| --- | --- |
| `README.md`（本文） | 产品背景、仓库、代码地图、历史、现状、上手清单 |
| [VOICE-HARMONY-UAT.md](./VOICE-HARMONY-UAT.md) | 2026-12-15 语音球 V2.4–V2.8 变更、鸿蒙打包前检查、真机用例和反馈模板 |
| [ENVIRONMENT.md](./ENVIRONMENT.md) | 本地开发环境、线上服务器、环境变量目录（仅变量名） |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Web / 安卓 APK / 鸿蒙 HAP / 服务器发布的完整 runbook |
| [CURRENT_STATE.md](./CURRENT_STATE.md) | 未提交变更、已知问题、安全警示、建议首批任务 |
| [AGENTS.md](./AGENTS.md) | 给 Codex 的仓库规则，建议复制到仓库根目录（Codex 会自动读取） |

UI 已获批的设计稿：`docs/ui-demo/2026-12-14-redesign/index.html`（含 `preview*.png`）。
在交接压缩包中，该设计稿一并放在 `demo/` 目录。

---

## 0.5 职责边界（2026-12-14 约定）

- **Codex：只负责前后端代码优化**
  - 前端：`Note-taking app frontend（V2.0）`（React 页面、组件、样式、services 调用）。
  - 后端：仓库根 `server.js` / `routes/` / `services/` 等。
  - 完成后本地 `npm run build` 自测，并输出变更清单与验证结果。
- **主助手（当前 Qoder 会话）：负责所有构建与发布**
  - 鸿蒙：`shisi-harmony/`、Web 资源同步、HAP 构建与签名（DevEco 环境只在主助手侧维护）。
  - 安卓 APK 打包、git 推送、服务器部署、回滚。
- Codex **不要**修改 `shisi-harmony/`、`.sign/`、`android/` 签名相关文件；
  不要执行 APK/HAP 打包、`git push`、`scp`、服务器操作。

---

## 1. 产品背景

**拾思** 是一款面向现代人的 AI 知识管理 App，核心定位：解决「懒惰、拖延，但又想进步」的矛盾——
**先把灵感和想法低门槛记下来，AI 再帮你把它们串成结构化知识**。

核心模块（均为独立路由页面）：

- **拾思（首页）**：星环语音球 + 8 个漂浮入口。轻触语音球口述想法，结束自动入「待整理」。
- **思库 `/siku`**：笔记列表 / 详情 / 富文本编辑器（Tiptap）。
- **思链 `/wiki`**：知识库 / 知识图谱（KG pipeline 产出）。
- **思圈 `/sicircle`**：社区、动态、私信。
- **Hi Brain `/assistant`**：AI 对话伙伴、知识生长。
- **待整理 `/inbox`**：语音 / 链接 / 扫描等入口先落库，稍后再整理。
- **今日回顾 `/review/today`**、**思想记忆 `/memory`**、**我的 `/profile`**。

多端形态：
- Web（生产环境经 Nginx 反代）
- 安卓 Capacitor App（applicationId `com.shisi.app.v2`）
- iOS Capacitor 工程（未重点维护）
- 鸿蒙 NEXT ArkWeb 客户端（复用同一份 React 前端，Core Speech Kit 离线语音）
- 历史遗留：Electron 桌面端（`electron/`）、Flutter 实验（`shisi_flutter/`）

---

## 2. 仓库与分支

- **GitHub**：`https://github.com/Ruofanffffff/ai-knowledge-base.git`
  （若为私有仓库，访问凭据由用户提供，本包不含。）
- **主开发分支**：`KnowlegeGraghpy`（注意：分支名是历史拼写，不是 KnowledgeGraphy，勿"纠正"）。
  `main` 是旧基线，日常开发与部署全部走 `KnowlegeGraghpy`。
- **提交纪律**：所有变更先在本地 commit + push 到 `origin/KnowlegeGraghpy`；
  服务器只执行 `git pull`，**禁止在服务器改源码或 commit**。
- **本地工作区（2026-12-14 迁移）**：主工作区已从 iCloud 同步目录迁到 `/Users/ruofanfeng/dev/trae_projects`（非 iCloud、纯 ASCII 路径）。
  本地 `.git` 已重建完整（分支 `KnowlegeGraghpy`、`HEAD=3c88624`、完整历史对象、`git status` 干净），可正常执行 git 操作。
  旧目录 `~/Documents/trae_projects` 仅保留作备份（其中部分文件是云端占位 dataless），**不要在那里执行 git 或继续开发**。
  历史上有 `/tmp/shisi-push` 部分克隆 + `commit-tree` 的应急推送方式，只在用户明确要求时使用。
- CI：仓库内有 `.github/workflows/ci.yml` 与 `token-check.yml`（内容以 GitHub 最新为准）。

---

## 3. 代码地图（monorepo 根目录）

```
trae_projects/
├── server.js                 # Express 入口（~5k 行），挂载全部 /api 路由
├── routes/                   # 30+ 路由模块：auth/user/kg/notes/wiki/short-videos/community/social/stt/hibrain...
├── services/                 # 业务服务：kgPipeline、rag、embedding、llmClient、notes、wiki、shortVideo、stt...
├── prisma/ + database/       # Prisma schema 与 SQLite 数据层
├── middleware/ controllers/ config/ utils/ scripts/
├── client/                   # 旧版 V1 前端（React 18 + AntD），服务器静态目录 client/dist 由 V2.0 构建产物覆盖
├── Note-taking app frontend（V2.0）/   # ★ 当前主前端（React 18.3 + Vite 6 + TS + Tailwind 4）
│   ├── src/app/pages/        # ShisiHome / NoteList(思库) / SiChain / SiCircle / HiBrain / Inbox / Profile...
│   ├── src/app/components/   # BottomNav、RootLayout、ScanRecognition、Mindmap*、ui/...
│   ├── src/app/services/     # api.ts(axios)、speechService、hibrainService、wikiService...
│   ├── src/styles/           # theme.css(设计令牌) home.css(首页) index.css(tiptap) tailwind.css
│   ├── src/app/routes.ts     # react-router 路由表；harmony 目标自动切 hash 路由
│   ├── android/              # Capacitor 安卓工程（含 dist_app/ 发布产物）
│   └── capacitor.config.json # appId com.shisi.app.v2，cleartext，StatusBar/Splash 配置
├── shisi-harmony/            # 鸿蒙 NEXT 工程（ArkWeb + Core Speech Kit），必须处于纯 ASCII 路径
├── deploy/                   # setup.sh、nginx.conf
├── docs/                     # 本交接包、ui-demo、API.md、KG_API.md、technical_specs...
├── android/ mobile/ ios/ electron/ shisi_flutter/ client/   # 历史/实验目录，非主链路
└── downloads/ uploads/       # 服务器侧静态目录（APK 下载、用户上传）
```

前端技术栈：React 18.3.1、Vite 6.3.5、TypeScript、Tailwind CSS 4.1.12、motion 12、
react-router 7.13、Tiptap 3、lucide-react、axios、Capacitor 6.2。
后端：Node.js + Express + Prisma(SQLite) + PM2 + Nginx；LLM 接入 DeepSeek / 通义千问 / 火山引擎；
鉴权走第三方 Authen 网关 + JWT；对象存储可选 S3/MinIO。

`server.js` 关键事实：
- 端口 `process.env.PORT || 3000`，监听 `0.0.0.0`。
- 静态资源：`express.static(client/dist)` → **前端构建产物必须落到仓库根的 `client/dist` 才生效**。
- `/uploads`、`/downloads` 为静态目录；SPA 兜底把未知路由回退到 `client/dist/index.html`。
- API 统一前缀 `/api`（auth/user/kg/notes/wiki/short-videos/community/social/stt/hibrain/thought-memory/rituals/inspiration/attachments/image-analysis/telemetry...）。

---

## 4. 历史与关键决策（时间线）

1. **V1 阶段**：`client/` 内 React + AntD 管理型前端，Express 直接托管；同期做了 Electron 桌面打包与 SQLite 存储。
2. **V2.0 重写**：新视觉语言（暖纸底 #F4F2EC、强调色 #5B5BD6、iOS 风格玻璃底栏），页面体系成型：
   拾思首页、思库、思链（知识图谱）、思圈、Hi Brain、待整理、今日回顾、思想记忆。
   生产环境从此以 V2.0 的构建产物为准（覆盖 `client/dist`）。
3. **AI 能力建设**：KG pipeline（实体/关系抽取、schema、wiki）、RAG 检索、短链视频入库（抖音链接解析 → 转录 → 待整理）、
   封面生成、语音识别（多 provider）、社区/私信/telemetry；服务端有基于 jest 的 property test 套件。
4. **移动端**：Capacitor 安卓/iOS；修复过原生语音识别（provider 判定链，历史 bug 是硬编码 `cloud_streaming` 导致移动端无结果）；
   XSS 与懒加载重构后产出 `shisi-3.9.0 ~ 3.9.4` 等 APK。
5. **鸿蒙 NEXT（2026-12）**：ArkWeb 容器复用 V2.0 前端，`VITE_TARGET=harmony` 单文件构建 + hash 路由；
   Core Speech Kit 离线语音桥；工程迁到 ASCII 路径 `shisi-harmony/`。相关提交：
   `40b3596` 新增鸿蒙客户端、`f423e5b` 迁 ASCII 路径、`f4a14bf` 语音参数修正、`31e15b5` 401 跳转改 hash 路由。
6. **2026-12-14 UI 重塑（进行中）**：HTML demo 已获用户批准（`docs/ui-demo/2026-12-14-redesign/`），
   已落地：设计令牌、满屏/安全区、4-tab 玻璃底栏、全新星环首页（语音球 + 8 漂浮入口 + 链接解析 + 扫码）。
   待做：登录页重做、思库/思链/我的视觉统一等（见 CURRENT_STATE.md）。

### 踩坑清单（不要重犯）

- **鸿蒙工程必须在纯 ASCII 路径**：hvigor 拒绝全角括号/中文标点（`（V2.0）` 都会失败）。
- **鸿蒙 ArkWeb 必须单文件 HTML**：`resource://rawfile` 的 origin 是 null，ES module 子资源被 CORS 拦截导致白屏。
- **鸿蒙 401 跳转必须用 hash 路由**：绝对路径 `/auth` 在 rawfile 下 404 白屏。
- **构建产物生效点是 `client/dist`**：只 build 不复制，线上永远是旧界面。
- **中文路径 + scp**：含全角括号的路径会让 scp 报 "No such file or directory"，先 `cd` 进目标目录再用相对路径。
- **语音 provider 链**：`VITE_STT_PROVIDER` / URL `sttProvider` / `localStorage.stt_provider`；
  鸿蒙原生桥 `window.shisiHarmony` 优先；UA 含 HarmonyOS 但无桥时强制 `cloud_streaming`（华为机型 native 无输出）。
- **Vite React 去重**：`vite.config.ts` 的 `dedupe` 不能删，否则 motion/tiptap 出现 Invalid hook call。
- **不要把仓库放回 iCloud 同步目录**：历史教训（见第 2 节），2026-12-14 已迁到 `~/dev/trae_projects`；iCloud 云端占位文件还会导致 `git`、rename 等操作卡死。

---

## 5. 当前状态（2026-12-14）

- 分支 `KnowlegeGraghpy`；本轮 UI 重塑与交接文档已推送，GitHub 最新提交 `3c88624`，重新 clone 即含最新星环首页。
  本机主工作区已迁到非 iCloud 路径 `/Users/ruofanfeng/dev/trae_projects`（旧 iCloud 目录仅作备份），详见 [CURRENT_STATE.md](./CURRENT_STATE.md)。
- 前端 `npm run build` 于 2026-12-14 通过；首页已在 360×780 移动视口下验证明/暗两套主题。
- 安卓当前版本 **3.12.0（versionCode 57）**，最近产物 `Note-taking app frontend（V2.0）/android/dist_app/shisi-3.12.0.apk`。
- 鸿蒙版本号与安卓对齐 3.12.0；新 Logo「雾光 Dot S」与 v6 开屏已落地，离线识别真机出字仍待现场回证。
- 服务器：阿里云 ECS `120.26.35.225`，项目 `/root/ai-knowledge-base`，PM2 守护，Nginx 反代。
- 安全遗留（务必先处理）：见 CURRENT_STATE.md「安全警示」。**本包与任何提交中都不得出现密钥值。**

---

## 6. 本地开发最短路径

```bash
# 0) 已有主工作区直接用 ~/dev/trae_projects；重新 clone 也不要放在 iCloud 目录
git clone -b KnowlegeGraghpy https://github.com/Ruofanffffff/ai-knowledge-base.git ~/dev/shisi
cd ~/dev/shisi

# 1) 后端
npm install
cp .env.example .env      # 变量含义见 ENVIRONMENT.md；值向用户索取
npx prisma generate
npx prisma migrate deploy  # 或按 README 的 SQLite 初始化方式
npm run server             # node server.js，默认 http://localhost:3000

# 2) 前端（另开终端）
cd "Note-taking app frontend（V2.0）"
npm install
npm run dev                # http://localhost:5173
```

说明：
- 前端开发态默认请求 `/api`（同源），需要一个能返回 `/api` 的后端；否则登录相关接口 401 会跳 `/auth`。
- 无麦克风的桌面/无头环境里点语音球只会切换 listening 状态后回弹，这是预期行为。
- 设计令牌在 `src/styles/theme.css`，首页样式在 `src/styles/home.css`，全局样式入口 `src/styles/index.css`。

---

## 7. 线上环境速览（详细见 ENVIRONMENT.md / DEPLOYMENT.md）

- 主机：阿里云 ECS，公网 `120.26.35.225`，SSH 用户 `root`（凭据由用户持有）。
- 目录：`/root/ai-knowledge-base`；进程管理 PM2；入口 Nginx（`deploy/nginx.conf`，80/443 → 127.0.0.1:3000）。
- Web：`http://120.26.35.225`
- API：`http://120.26.35.225:3000/api`（明文 HTTP；鸿蒙工程已允许 cleartext，后续建议上 HTTPS）
- APK 下载：`http://120.26.35.225/downloads/shisi-x.y.z.apk`（对应服务器 `/root/ai-knowledge-base/downloads`）
- 数据库：SQLite —— `data/knowledge_graph.db`（Prisma，路径硬编码在 `prisma/schema.prisma`）与 `data/users.db`（`database/initUserDB.js`）；`.env` 的 `DATABASE_URL` 是遗留 PostgreSQL 示例，Prisma schema 不读取。

---

## 8. 发布流程（用户的既定"四步仪式"）

> 执行者：**主助手**。Codex 只交付经本地构建验证的代码变更，不执行 APK/HAP 打包、推送与部署。

每次迭代 / 修 bug 后必须走完：

1. **重打安卓 APK**：`shisi-x.y.z.apk` → `Note-taking app frontend（V2.0）/android/dist_app/`
2. **推送代码**：commit + push 到 `origin/KnowlegeGraghpy`
3. **上传 APK**：
   ```bash
   cd "Note-taking app frontend（V2.0）/android/dist_app"
   scp shisi-x.y.z.apk root@120.26.35.225:/root/ai-knowledge-base/downloads/
   ```
4. **服务器部署**：`git pull` → `npm install` → 重建前端 → 覆盖 `client/dist` → `pm2 restart all`

可复制命令、前置检查和回滚方式见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

---

## 9. Codex 上手清单

1. 通读本包 5 个文件；把 `AGENTS.md` 复制到仓库根目录。
2. `git clone` 到非 iCloud 路径，确认在 `KnowlegeGraghpy` 分支。
3. 按第 6 节把前后端跑起来，打开首页确认星环 UI 正常（若从 GitHub 拿到的还是旧首页，见 CURRENT_STATE.md）。
4. `npm run build`（前端目录）必须通过后再改代码。
5. `.env`、`*.keystore`、`shisi-harmony/`、服务器 SSH/PM2/SCP 一律不碰（这些属于主助手职责），永远不要把这些值写进代码或文档。
6. 提交遵循仓库现有 commit 风格（中文、`feat/fix/refactor:` 前缀可选），推送由主助手执行，禁止 force push。
7. Codex 交付到"代码 + 本地构建验证"为止；APK/HAP 打包与线上部署由主助手按第 8 节执行，服务器上只 pull，不改源码。

### 给 Codex 的启动提示词（可直接粘贴）

> 你在 `ai-knowledge-base` 仓库（分支 `KnowlegeGraghpy`）工作。先读 `docs/codex-handoff/README.md`、
> `ENVIRONMENT.md`、`DEPLOYMENT.md`、`CURRENT_STATE.md` 和根目录 `AGENTS.md`，按其中约束行事。
> 你的职责只限**前后端代码优化**：主前端 `Note-taking app frontend（V2.0）` 与仓库根后端；
> 鸿蒙（`shisi-harmony/`、HAP 构建与签名）、安卓 APK 打包、git 推送和服务器部署由主助手负责，你不要执行。
> 生产静态目录是仓库根 `client/dist`（`client/` 源码是旧版，不要在上面做新功能）。
> 不要读取或输出任何密钥值；不要修改 `.env`、`*.keystore`、`shisi-harmony/.sign/`；不要 force push；
> 修改前端后必须 `npm run build` 通过，并在 360×780 的移动视口自测明暗主题；完成后列出变更清单与验证结果。
