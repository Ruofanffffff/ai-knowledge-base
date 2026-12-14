# 构建与发布手册

> 执行者：**主助手**。Codex 只负责前后端代码优化与本地 `npm run build` 验证，不执行以下任何打包、推送、上传、部署命令。
> 本手册保留给 Codex 作为环境约束参考（例如它需要知道 `client/dist` 是生产静态目录）。

> 所有命令以仓库根 `/root/ai-knowledge-base`（服务器）或本地仓库根为基准。
> 前端目录名含全角括号：`Note-taking app frontend（V2.0）`，命令里**必须加引号**。
> 发布 = 用户既定四步：APK → git push → scp 上传 APK → 服务器 pull/构建/重启。

## 0. 发布前检查

- [ ] `cd "Note-taking app frontend（V2.0）" && npm run build` 通过
- [ ] 移动视口 360×780 下打开首页/改动页，明暗主题各看一眼
- [ ] `git status` 确认没有 `.env`、`*.keystore`、`shisi-harmony/.sign/` 被暂存
- [ ] 版本号已更新：`android/app/build.gradle` 的 `versionName`/`versionCode`（鸿蒙 README 版本号同步）

---

## 1. Web 发布（服务器静态前端）

### 本地

```bash
cd "Note-taking app frontend（V2.0）"
npm install            # 首次或依赖变更
npm run build          # 产出 dist/
cd ..
git add <具体文件>      # 避免 git add -A 带上敏感文件
git commit -m "feat: 首页星环重塑"
git push origin KnowlegeGraghpy
```

### 服务器

```bash
cd /root/ai-knowledge-base
git pull origin KnowlegeGraghpy
npm install                              # 根依赖（后端）

cd "Note-taking app frontend（V2.0）"
npm install
npm run build

# 关键：生产静态目录是仓库根 client/dist，必须覆盖
rm -rf ../client/dist
cp -R dist ../client/dist
# 或：rsync -a --delete dist/ ../client/dist/

cd /root/ai-knowledge-base
pm2 status
pm2 restart all                          # 或 pm2 restart shisi-app
curl -sI http://127.0.0.1:3000 | head -3 # 回验 200
```

> 只 build 不覆盖 `client/dist` = 线上仍是旧界面（历史上多次踩坑）。

### 首次/重建服务器（参考 `DEPLOY_GUIDE.md`）

```bash
git clone -b KnowlegeGraghpy https://github.com/Ruofanffffff/ai-knowledge-base.git
cd ai-knowledge-base
chmod +x deploy/setup.sh && ./deploy/setup.sh   # 安装 Node/PM2/Nginx
npm install
cp .env.example .env && nano .env               # 填变量，值由用户提供
mkdir -p data uploads downloads
npx prisma generate && npx prisma migrate deploy
pm2 start server.js --name "shisi-app"
pm2 startup && pm2 save
# Nginx：把 deploy/nginx.conf 配到 sites-available，改 server_name 后 nginx -t && systemctl restart nginx
```

---

## 2. 安卓 APK 发布

工程：`Note-taking app frontend（V2.0）/android`（Capacitor 6，applicationId `com.shisi.app.v2`）。

```bash
cd "Note-taking app frontend（V2.0）"
# 1) 更新版本号（两处）
#    android/app/build.gradle: versionCode +1，versionName "x.y.z"
# 2) 构建 Web 并同步到原生工程
npm run build
npx cap sync android

# 3) 编译 release（JDK 17 必须显式指定；项目自带 .tools/jdk-17.0.18+8）
cd android
export JAVA_HOME="/Users/<user>/dev/trae_projects/.tools/jdk-17.0.18+8/Contents/Home"
./gradlew assembleRelease
# 产物：app/build/outputs/apk/release/shisi-x.y.z.apk（outputFileName 规则在 build.gradle）

# 4) 归档到 dist_app
cp app/build/outputs/apk/release/shisi-x.y.z.apk dist_app/
```

上传（**不要在含中文的绝对路径直接 scp**，先 cd 用相对路径）：

```bash
cd "Note-taking app frontend（V2.0）/android/dist_app"
scp "shisi-x.y.z.apk" root@120.26.35.225:/root/ai-knowledge-base/downloads/
```

完成后用户可从 `http://120.26.35.225/downloads/shisi-x.y.z.apk` 下载。

> 签名：`android/app/shisi-release.keystore` 在本地（`*.keystore` 已 gitignore）。
> **注意**：当前 `build.gradle` 里硬编码了 storePassword/keyPassword/keyAlias —— 见 CURRENT_STATE.md，
> 改造时把口令移到 `local.properties`/环境变量，不要更换 keystore 除非用户明确同意（会影响已装用户升级）。

---

## 3. 鸿蒙 HAP 发布（仅主助手执行，Codex 不要操作）

> 鸿蒙构建、签名与真机安装固定由主助手负责。Codex 不需要 DevEco 环境，也不要修改 `shisi-harmony/`。

前置：DevEco Studio（Intel 版）+ HarmonyOS NEXT SDK（API 12+）；工程路径必须是纯 ASCII。

```bash
# 1) 同步 Web 资源（在仓库根执行）
bash shisi-harmony/scripts/sync-web.sh
#    内部会执行 V2.0 的 npm run build:harmony，并复制 dist-harmony → entry/src/main/resources/rawfile/www

# 2) 命令行编译未签名 HAP（无界面）
cd shisi-harmony
export NODE_HOME=/Applications/DevEco-Studio.app/Contents/tools/node
export PATH="$NODE_HOME/bin:$PATH"
export DEVECO_SDK_HOME=/Applications/DevEco-Studio.app/Contents/sdk
/Applications/DevEco-Studio.app/Contents/tools/hvigor/bin/hvigorw \
  assembleHap --mode module -p product=default -p buildMode=debug --no-daemon

# 3) 首次签名：用 DevEco 打开工程 → Project Structure → Signing Configs →
#    勾选 Automatically generate signature（需要连真机 + 华为账号联网）
#    签名材料写入本机 ~/.ohos/config 与工程内 .sign/sign-config.json5（已被 gitignore，配置在 .sign 不生效于 build-profile）

# 4) 安装
hdc install -r entry/build/default/outputs/default/entry-default-signed.hap
```

成立前提/边界：
- 每次改前端都要重新跑 `sync-web.sh`，否则 HAP 里是旧 Web。
- `VITE_TARGET=harmony` 构建是单文件 HTML + hash 路由；401 跳转由 `api.ts` 自动用 `#/auth`。
- Core Speech Kit：`online: 1` 表示离线模式，`recognizerMode: 'long'`；传 0 会报 `Asr CreateEngineParams is wrong!`。
- API 目前是明文 `http://120.26.35.225:3000/api`，工程已允许 cleartext。

---

## 4. 回滚

- **代码回滚**：
  ```bash
  cd /root/ai-knowledge-base
  git log --oneline -5                 # 找上一个稳定提交
  git checkout <stable-sha>            # 临时回到稳定版（处于 detached HEAD）
  # 重建前端 + 覆盖 client/dist + pm2 restart all
  # 用户确认后再 git checkout KnowlegeGraghpy && git pull
  ```
  禁止在服务器上 `git reset --hard` 丢用户改动；服务器不应有本地修改。
- **前端回滚**：`client/dist` 覆盖前可先 `mv client/dist client/dist.bak-$(date +%m%d)`，出问题秒回。
- **APK 回滚**：下载目录保留历史包；把上一个稳定包重新 scp 上传并公告即可（Android 不支持降级安装，需先卸载）。
- **数据库**：上线前涉及 Prisma migration 时先备份 SQLite 文件：`data/knowledge_graph.db`（Prisma）与 `data/users.db`（用户库）。实际路径由 `prisma/schema.prisma` 与 `database/initUserDB.js` 固定，`.env` 的 `DATABASE_URL` 不决定它们（该变量是遗留的 PostgreSQL 示例）。

---

## 5. 发布后回验清单

- [ ] `curl -sI http://120.26.35.225` 返回 200，页面标题「拾思」
- [ ] 首页星环/底栏/胶囊在真机正常（Android WebView 注意状态栏安全区）
- [ ] 登录 → 思库 → 待整理主链路可用（需要后端与外部 LLM 正常）
- [ ] 新 APK 可从 `/downloads/` 下载且包名/版本号正确
- [ ] `pm2 logs --lines 50` 无启动报错
- [ ] 鸿蒙：真机启动不白屏、语音按钮有回调（离线出字需现场说话验证）
