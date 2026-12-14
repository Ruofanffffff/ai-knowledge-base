# 环境文档（本地与线上）

> 只列环境和变量**名称**及用途，不包含任何值。变量值从用户本地 `.env` 或服务器 `/root/ai-knowledge-base/.env` 获取；
> 交接/提交/截图中禁止出现密钥、口令、token。

> 分工：鸿蒙构建环境（DevEco Studio、SDK、签名、`.sign/`）由主助手维护，Codex 无需安装或使用；
> Codex 本地只需要 Node.js + npm + 安卓可选 JDK，用于前后端开发与 `npm run build` 验证。

> **当前本机主工作区（2026-12-14 迁移）**：`/Users/ruofanfeng/dev/trae_projects`（非 iCloud、纯 ASCII 路径）。
> 旧 iCloud 目录 `~/Documents/trae_projects` 仅作备份保留，不要在那里开发或执行 git。

## 1. 本地开发环境

| 项 | 要求 |
| --- | --- |
| OS | macOS（用户机器为 Intel Mac；CI/服务器为 Linux） |
| Node.js | ≥ 18（本机实测 v24.22.1；Vite 6 要求 18+） |
| npm | 随 Node |
| Android 构建 JDK | 项目自带 `.tools/jdk-17.0.18+8`（mac 包，`Contents/Home`），构建时 `export JAVA_HOME` 指向它 |
| 鸿蒙构建 | DevEco Studio（Intel 版）内置 node / SDK / hvigor / hdc，见 `shisi-harmony/README.md` |
| 数据库 | SQLite 本地文件，无需独立数据库服务：`data/knowledge_graph.db`（Prisma，路径硬编码在 `prisma/schema.prisma`）、`data/users.db`（`database/initUserDB.js`）；`.env` 的 `DATABASE_URL`（postgresql 示例）为遗留配置，Prisma schema 不读取 |

### 常用命令

```bash
# 后端（仓库根）
npm install
npm run server              # node server.js，PORT 默认 3000
# 前端（Note-taking app frontend（V2.0）目录）
npm install
npm run dev                 # 开发服务器，默认 5173
npm run build               # dist/（Web/安卓用）
npm run build:harmony       # dist-harmony/（鸿蒙单文件产物）
```

> 仓库根的 `npm run dev`（concurrently server + `client`）指向**旧版 client**，日常开发不用它；用上面两个命令分别起。

### 前端环境变量（V2.0 目录）

| 变量 | 作用 | 备注 |
| --- | --- | --- |
| `VITE_API_URL` | API 基地址 | 开发态默认 `/api`（`src/app/services/api.ts`） |
| `VITE_TARGET` | 构建目标 | `harmony` 时切 hash 路由 + 相对路径 + 单文件内联 |
| `VITE_STT_PROVIDER` | 语音识别 provider | 也可用 URL `?sttProvider=` 或 `localStorage.stt_provider` 覆盖 |
| `VITE_API_BASE_URL` / `VITE_ENABLE_AUTO_REFRESH` / `VITE_AUTO_REFRESH_INTERVAL` / `VITE_DEBUG_MODE` | 旧版生产变量 | 见根 `.env.production`，V2.0 主要用 `VITE_API_URL` |

### 后端环境变量分类（根 `.env.example`，仅变量名）

按用途分组，需要时向用户索取具体值：

- **鉴权 / JWT**：`AUTHEN_APP_ID`、`AUTHEN_APP_SECRET`、`AUTHEN_GATEWAY_URL`、`AUTHEN_JWT_SECRET`
- **数据库**：`DATABASE_URL`（遗留 PostgreSQL 示例；实际 SQLite 文件为 `data/knowledge_graph.db` 与 `data/users.db`，Prisma schema 不读取该变量）
- **LLM 供应商**：`DEEPSEEK_API_KEY`、`QWEN_API_KEY`、`VOLCENGINE_API_KEY`；
  `TEXT_LLM_PROVIDER/MODEL/TIMEOUT`、`MULTIMODAL_LLM_*`、`IMAGE_GEN_LLM_*`、`VIDEO_LLM_*`、
  `LLM_TIMEOUT`、`LLM_TEMPERATURE`、`LLM_MAX_CONCURRENT`、`LLM_MAX_RETRIES`、`LLM_BATCH_SIZE`
- **LLM 预处理（开关/阈值/超时）**：`ENABLE_LLM_PREPROCESSING`、`LLM_PREPROCESSING_*`（缓存、并发、各阶段超时、覆盖率阈值）
- **知识图谱管线**：`KG_ENABLED`、`KG_SERVICE_ENABLED`、`KG_*`（并发、批量、缓存、队列、置信度、告警阈值、Token 限额）、
  `PIPELINE_*`（实体/关系/归一化的 LLM/规则/NER 开关）、`ENABLE_HIERARCHICAL_EXTRACTION`、`ENABLE_HUMAN_READABLE_KG`、
  `ENABLE_RELATION_DESCRIPTIONS`、`ENABLE_FIELD_EXTRACTION_CACHE`、`AUTO_BUILD_KG`
- **文档/笔记限制**：`NOTES_ALLOWED_DOCUMENT_TYPES`、`NOTES_ALLOWED_IMAGE_TYPES`、`NOTES_ALLOWED_TABLE_TYPES`、
  `NOTES_MAX_ATTACHMENT_SIZE`、`SEGMENT_*`、`PROCESSING_TIMEOUT_MS`、`QUALITY_SCORE_THRESHOLD`
- **对象存储（可选）**：`S3_ENDPOINT`、`S3_REGION`、`S3_BUCKET_NAME`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY`、`S3_USE_SSL`
- **抖音 CLI（短链入库）**：`DOUYIN_CLI_ENABLED`、`DOUYIN_CLI_BIN`、`DOUYIN_CLI_AUTH_DIR`、`DOUYIN_FAVORITES_OWNER_ID`
- **Wiki**：`WIKI_ENABLED`
- **其他**：`DOCUMENT_PROCESSING_ENABLED`、`DESCRIPTION_GENERATION_METHOD`、`RELATION_DESCRIPTION_LANGUAGE`、
  `CRITICAL_FIELD_WEIGHT_THRESHOLD`、`COVERAGE_THRESHOLD_WARNING/ERROR`、`USE_PIPELINE`、`VECTOR_*` 如出现

> `.env`、`.env.local`、`.env.*.local` 已在 `.gitignore`；`*.keystore` 亦忽略。
> **但注意**：`android/app/build.gradle` 中目前有硬编码的签名口令；`shisi-harmony/.sign/` 已被 `shisi-harmony/.gitignore` 忽略，已核实不在版本库及历史中（2026-12-14）——见 CURRENT_STATE.md 安全警示。

## 2. 线上服务器（阿里云 ECS）

| 项 | 值 |
| --- | --- |
| 公网 IP | `120.26.35.225` |
| SSH | `root@120.26.35.225`（凭据仅用户持有，禁止写入文档/代码） |
| 项目根 | `/root/ai-knowledge-base` |
| 分支 | `KnowlegeGraghpy`（服务器只 `git pull`） |
| 进程管理 | PM2，进程名 `shisi-app`（部署脚本中常直接 `pm2 restart all`） |
| 反向代理 | Nginx，配置模板 `deploy/nginx.conf`，转发 `127.0.0.1:3000`；开放 80/443 |
| 后端端口 | 3000（`server.js` 监听 `0.0.0.0`） |
| 前端静态目录 | `/root/ai-knowledge-base/client/dist`（V2.0 `dist` 复制过来） |
| APK 下载目录 | `/root/ai-knowledge-base/downloads` → `http://120.26.35.225/downloads/` |
| 用户上传目录 | `/root/ai-knowledge-base/uploads` → `/uploads` |
| 环境文件 | `/root/ai-knowledge-base/.env`（实际值只在此处/用户本机） |
| 数据库 | SQLite 文件：`data/knowledge_graph.db`（Prisma）与 `data/users.db`（用户库），路径由 `prisma/schema.prisma` 与 `database/initUserDB.js` 固定，不由 `DATABASE_URL` 决定 |
| 访问地址 | Web `http://120.26.35.225`；API `http://120.26.35.225:3000/api` |

### 网络拓扑

```
浏览器/App ──80/443──> Nginx ──> Express :3000 ──> SQLite / 本地文件(uploads,downloads)
                                   │
                                   └──> 外部 LLM / ASR / Authen 网关（出站 HTTPS）
```

### 第三方依赖（出站）

- **Authen 网关**：登录/注册/鉴权（`AUTHEN_*`）。
- **LLM**：DeepSeek、通义千问（DashScope）、火山引擎（Volcengine）。
- **对象存储（可选）**：S3 / MinIO。
- **抖音 CLI**：本机/服务器上的抖音官方 CLI，用于收藏夹与链接解析（`DOUYIN_CLI_*`）。
- **鸿蒙**：AGC（华为）用于调试签名与设备注册；运行时不依赖华为云。

## 3. 多端环境差异

| 形态 | 加载方式 | API | 语音 |
| --- | --- | --- | --- |
| Web | Nginx → client/dist | 同源 `/api` | Web Speech API / 云流式 |
| 安卓（Capacitor） | WebView 加载内置 dist，`androidScheme: http`，cleartext | 线上 `http://120.26.35.225` | 原生 SpeechRecognizer（`native`），失败回退 `cloud_streaming` |
| 鸿蒙 NEXT | ArkWeb 加载 `resource://rawfile/www`（单文件 HTML，hash 路由） | 明文 `http://120.26.35.225:3000/api` | Core Speech Kit 离线识别（原生桥 `window.shisiHarmony`） |
| iOS | Capacitor | 同安卓 | 原生识别（维护度低） |

鸿蒙构建时必须 `VITE_TARGET=harmony`，否则 module 子资源会被 ArkWeb 的 CORS 拦截导致白屏。
