# 拾思鸿蒙版（HarmonyOS NEXT）设计

## 目标

在仓库根 `shisi-harmony/` 新增可安装的 HarmonyOS NEXT HAP（独立于含中文括号的前端目录，因 hvigor 不接受非 ASCII 路径）：
- 复用现有 React 前端，通过 ArkWeb 加载打包进 `rawfile/www/` 的静态资源。
- 保留语音输入：ArkTS 侧用 Core Speech Kit 离线识别，经 `javaScriptProxy` 桥回传文本。
- 数据仍走现有后端 `http://120.26.35.225:3000/api`。
- 版本与安卓对齐：`3.11.0`，versionCode `56`，bundleName `com.shisi.app.v2`。

## 非目标

- 不做 ArkUI 原生页面重写。
- 不接 AppGallery 发布签名；首版为调试签名 HAP，个人设备安装。
- 不接云端流式 ASR；Core Speech Kit 不可用时语音降级为键盘输入。

## Web 侧改动

- `vite.config.ts`：`VITE_TARGET=harmony` 时 `base: './'`，并启用 `vite-plugin-singlefile` 把 JS/CSS 内联进单个 HTML。
  原因：ArkWeb `resource://rawfile` 页面 origin 为 `null`，ES module 子资源会被 CORS 拦截，多文件产物会白屏。
- `package.json`：新增 `build:harmony`，输出 `dist-harmony`。
- `routes.ts`：鸿蒙构建使用 `createHashRouter`，其余平台保持 `createBrowserRouter`。
- `speechService.ts`：新增 `harmony` provider，优先检测 `window.shisiHarmony` 桥；
  语音事件经 `window.__shisiSpeechEvent(kind, payloadJson)` 回传。

## 鸿蒙工程

- Stage 模型，`entry` 模块，页面 `pages/Index`。
- `Index.ets`：`Web` 加载 `$rawfile('www/index.html')`，开启 JS、DOM Storage、文件访问与 mixed content。
- `ShisiSpeechBridge.ets`：`javaScriptProxy` 暴露 `startSpeech/stopSpeech/getPlatformInfo`；
  申请麦克风权限后创建 Core Speech Kit 引擎，`onResult` 转发 partial/final。
- `EntryAbility.ets`：加载 `pages/Index`。
- 权限：`ohos.permission.INTERNET`、`ohos.permission.MICROPHONE`。
- 网络安全配置允许明文 HTTP；Android 现有包同时保留 `usesCleartextTraffic`。

## 构建流程

1. `npm run build:harmony`，或执行 `shisi-harmony/scripts/sync-web.sh` 完成构建与拷贝。
2. DevEco Studio 打开 `shisi-harmony/`，Sync。
3. 登录华为账号，自动签名（debug）。
4. Build HAP，`hdc install` 到 HarmonyOS NEXT 真机。

## 验证

- 本地：Vite harmony 构建成功、相对资源路径、hash 路由（浏览器验证）。
- ArkTS：DevEco Studio 26.0.1（API 26）下 `assembleHap` 编译通过，产物 `entry-default-signed.hap`（含 `rawfile/www`）。
- 真机已验证：签名 HAP 安装启动、单文件 HTML 无白屏；`window.shisiHarmony` 注入且 `getPlatformInfo` 返回 `3.11.0`；从 `origin: null` 页面请求 `http://120.26.35.225:3000/api/health` 返回 200（CORS、明文 HTTP 均正常）；麦克风授权、`setListener`、`StartRecognizer` 均成功；原生 `start`/`partial`/`final`/`end` 事件经 `runJavaScript` 回填录音面板。
- 待人工：真实说话识别出文本（远程无法向手机麦克风注入语音）。
- 已知约束：hvigor 拒绝中文全角括号路径；`createEngine` 在 API 26 为 Promise 且 `finish()` 同步返回；`getContext` 已废弃，改用 `UIContext.getHostContext()`；Core Speech Kit 的 `online` 必须为 `1`（离线模式，唯一支持），传 0 报 `Asr CreateEngineParams is wrong!`。

## 发布边界

- 不改后端；安卓 3.11.0 包不受影响。
- 代码与鸿蒙工程（`shisi-harmony/`）推送到 `KnowlegeGraghpy`；签名材料保存在本机 `~/.ohos/config/` 与 `.sign/sign-config.json5`（gitignore），不入库。
