# 拾思鸿蒙版（HarmonyOS NEXT）

用 ArkWeb 复用 V2.0 React 前端，Core Speech Kit 提供离线语音识别。版本与安卓对齐：`3.11.0`（versionCode 56）。

> 工程必须放在**纯 ASCII 路径**下，hvigor 不接受中文全角括号（`（V2.0）`）等字符，因此本工程独立于前端目录，放在仓库根的 `shisi-harmony/`。

## 1. 同步 Web 资源

在仓库根目录执行：

```bash
bash shisi-harmony/scripts/sync-web.sh
```

脚本会在 `Note-taking app frontend（V2.0）/` 运行 `npm run build:harmony`（hash 路由 + 相对资源路径），并把产物复制到
`shisi-harmony/entry/src/main/resources/rawfile/www/`。每次改完前端都要重新执行。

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

本机没有华为签名证书，命令行只能产出 `entry-default-unsigned.hap`，**无法直接装到真机**。签名必须由 DevEco 用华为账号完成：

1. 用 DevEco 打开 `shisi-harmony/`，右上角登录华为账号。
2. `File > Project Structure > Signing Configs`，勾选 **Automatically generate signature**，等待自动生成并应用。
3. `Build > Build Hap(s)/APP(s) > Build Hap(s)`。
4. 产物通常在：
   `entry/build/default/outputs/default/entry-default-signed.hap`
5. 安装：
   ```bash
   hdc install -r entry/build/default/outputs/default/entry-default-signed.hap
   ```

首次自动签名需要联网并在 AGC 注册调试设备。上架应用市场需要另外创建发布证书/Profile。

## 5. 已知边界

- 数据接口是明文 `http://120.26.35.225:3000/api`，工程已允许 cleartext；后续建议切 HTTPS。
- 语音走 Core Speech Kit 离线识别；机型不支持或权限被拒时，语音按钮会提示错误，可改用键盘输入。
- 当前 API 26 的 `createEngine` 为异步 Promise；工程按 API 26 签名实现，兼容 5.0.0(12) 及以上。
- 安卓 3.11.0 包不受影响。
