# 拾思鸿蒙版（HarmonyOS NEXT）

用 ArkWeb 复用 V2.0 React 前端，Core Speech Kit 提供离线语音识别。版本与安卓对齐：`3.12.0`（versionCode 57）。

> 工程必须放在**纯 ASCII 路径**下，hvigor 不接受中文全角括号（`（V2.0）`）等字符，因此本工程独立于前端目录，放在仓库根的 `shisi-harmony/`。

## 1. 同步 Web 资源

在仓库根目录执行：

```bash
bash shisi-harmony/scripts/sync-web.sh
```

脚本会在 `Note-taking app frontend（V2.0）/` 运行 `npm run build:harmony`（hash 路由 + 相对资源路径 + `vite-plugin-singlefile` 单文件内联），并把产物复制到
`shisi-harmony/entry/src/main/resources/rawfile/www/`。每次改完前端都要重新执行。

> ArkWeb 以 `resource://rawfile` 加载页面时 origin 为 `null`，ES module 子资源会被 CORS 拦截导致白屏，因此鸿蒙构建必须打成单文件 HTML。

## 2. 安装 DevEco Studio

1. 从华为开发者官网下载 **DevEco Studio Mac（Intel）** 版本并安装。
2. 启动后用华为账号登录，按提示同意协议。
3. 打开 SDK Manager，安装 **HarmonyOS NEXT SDK（API 12 或更高）** 与对应 Build Tools。
4. 手机开启开发者模式与 USB 调试，连接 Mac，确认 `hdc devices` 能看到设备。

## 3. 打开工程

用 DevEco Studio 打开本目录 `shisi-harmony/`，等待 Sync 完成。

工程使用 `compatibleSdkVersion: 5.0.0(12)`；如果本机 SDK 更新，按 IDE 提示改成已安装版本。

命令行编译（已验证通过，产物为未签名 HAP）：

```bash
cd shisi-harmony
export NODE_HOME=/Applications/DevEco-Studio.app/Contents/tools/node
export PATH="$NODE_HOME/bin:$PATH"
export DEVECO_SDK_HOME=/Applications/DevEco-Studio.app/Contents/sdk
/Applications/DevEco-Studio.app/Contents/tools/hvigor/bin/hvigorw \
  assembleHap --mode module -p product=default -p buildMode=debug --no-daemon
```

## 4. 签名与安装

首次需要由 DevEco 用华为账号完成自动签名（`File > Project Structure > Signing Configs`，勾选 **Automatically generate signature**）。签名材料由 DevEco 写入本机 `~/.ohos/config/` 和工程内 `.sign/sign-config.json5`（已 gitignore），`build-profile.json5` 不再保存证书路径或密码。

完成一次自动签名后，上面的命令行即可直接产出 `entry-default-signed.hap`，安装：

```bash
hdc install -r entry/build/default/outputs/default/entry-default-signed.hap
```

首次自动签名需要联网并在 AGC 注册调试设备。上架应用市场需要另外创建发布证书/Profile。

## 5. 已知边界

- 数据接口是明文 `http://120.26.35.225:3000/api`，工程已允许 cleartext；后续建议切 HTTPS。
- 语音走 Core Speech Kit 离线识别；机型不支持或权限被拒时，语音按钮会提示错误，可改用键盘输入。
- Core Speech Kit 的 `online` 参数 **1 表示离线模式**（目前唯一支持的模式）；传 0 会报 `Asr CreateEngineParams is wrong!`。工程使用 `online: 1` 与 `recognizerMode: 'long'` 支持连续听写，用户再次点击“捕捉”结束。
- 当前 API 26 的 `createEngine` 为异步 Promise；工程按 API 26 签名实现，兼容 5.0.0(12) 及以上。
- 安卓 3.11.0 包不受影响。
