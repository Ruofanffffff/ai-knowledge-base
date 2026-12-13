# 拾思鸿蒙版（HarmonyOS NEXT）

用 ArkWeb 复用 V2.0 React 前端，Core Speech Kit 提供离线语音识别。版本与安卓对齐：`3.11.0`（versionCode 56）。

## 1. 同步 Web 资源

在 `Note-taking app frontend（V2.0）` 目录执行：

```bash
bash harmony/scripts/sync-web.sh
```

脚本会运行 `npm run build:harmony`（hash 路由 + 相对资源路径），并把产物复制到
`harmony/entry/src/main/resources/rawfile/www/`。每次改完前端都要重新执行。

## 2. 安装 DevEco Studio

1. 从华为开发者官网下载 **DevEco Studio Mac（Intel）** 版本并安装。
2. 启动后用华为账号登录，按提示同意协议。
3. 打开 SDK Manager，安装 **HarmonyOS NEXT SDK（API 12 或更高）** 与对应 Build Tools。
4. 手机开启开发者模式与 USB 调试，连接 Mac，确认 `hdc devices` 能看到设备。

## 3. 打开工程

用 DevEco Studio 打开本目录 `harmony/`，等待 Sync 完成。

若首次打开提示缺少 hvigor wrapper：

- 先尝试 `File > Sync and Refresh Project`；
- 仍失败时，用 DevEco 新建一个 Empty Ability 工程（bundleName 填 `com.shisi.app.v2`），
  把本目录的 `AppScope/`、`entry/src/` 与两个 `build-profile.json5` 覆盖过去，再 Sync。

工程使用 `compatibleSdkVersion: 5.0.0(12)`；如果本机 SDK 更新，按 IDE 提示改成已安装版本。

## 4. 签名与安装

1. `File > Project Structure > Signing Configs`，勾选 **Automatically generate signature** 并登录。
2. `Build > Build Hap(s)/APP(s) > Build Hap(s)`。
3. 产物通常在：
   `entry/build/default/outputs/default/entry-default-signed.hap`
4. 安装：
   ```bash
   hdc install -r entry/build/default/outputs/default/entry-default-signed.hap
   ```

首版是调试签名 HAP，适合个人设备安装；上架应用市场需要另外在 AGC 创建应用并配置发布证书/Profile。

## 5. 已知边界

- 数据接口是明文 `http://120.26.35.225:3000/api`，工程已允许 cleartext；后续建议切 HTTPS。
- 语音走 Core Speech Kit 离线识别；机型不支持或权限被拒时，语音按钮会提示错误，可改用键盘输入。
- 本机当前没有 DevEco/SDK，ArkTS 首次编译可能需要按实际 SDK 修正少量 API 签名。
- 安卓 3.11.0 包不受影响。
