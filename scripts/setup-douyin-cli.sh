#!/usr/bin/env bash
set -euo pipefail

VERSION="${DOUYIN_CLI_VERSION:-1.0.12}"
BASE_URL="${DOUYIN_CLI_BASE_URL:-https://lf-aihub.douyinpic.com/obj/developer/douyin-open-cli}"
INSTALL_DIR="${DOUYIN_CLI_INSTALL_DIR:-/usr/local/bin}"
AUTH_DIR="${DOUYIN_CLI_AUTH_DIR:-/root/.config/shisi/douyin-open-cli}"

case "$(uname -m)" in
  x86_64|amd64) ARCH=amd64 ;;
  aarch64|arm64)
    echo "douyin-open-cli 目前不支持 Linux arm64，请在 x86_64 服务器运行。" >&2
    exit 1
    ;;
  *)
    echo "不支持的架构：$(uname -m)" >&2
    exit 1
    ;;
esac

if [ "$(id -u)" -ne 0 ] && [ ! -w "$INSTALL_DIR" ]; then
  echo "没有写入 $INSTALL_DIR 的权限，请用 root 或 sudo 运行。" >&2
  exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

PKG="douyin-open-cli-${VERSION}-linux-${ARCH}.tar.gz"
echo "下载 $BASE_URL/$PKG"
curl -fL --retry 3 --connect-timeout 15 -o "$TMP_DIR/$PKG" "$BASE_URL/$PKG"
tar -xzf "$TMP_DIR/$PKG" -C "$TMP_DIR"

BIN="$(find "$TMP_DIR" -maxdepth 3 -type f -name douyin-open-cli | head -n 1)"
if [ -z "$BIN" ]; then
  echo "安装包中未找到 douyin-open-cli 可执行文件。" >&2
  exit 1
fi

install -m 0755 "$BIN" "$INSTALL_DIR/douyin-open-cli"
mkdir -p "$AUTH_DIR"
chmod 700 "$AUTH_DIR"

echo
echo "已安装：$INSTALL_DIR/douyin-open-cli"
echo "登录票据目录：$AUTH_DIR"
echo
echo "下一步："
echo "  export DOUYIN_CLI_AUTH_DIR=$AUTH_DIR"
echo "  $INSTALL_DIR/douyin-open-cli auth login"
echo
echo "登录成功后，在 .env 中配置："
echo "  DOUYIN_CLI_ENABLED=1"
echo "  DOUYIN_CLI_BIN=$INSTALL_DIR/douyin-open-cli"
echo "  DOUYIN_CLI_AUTH_DIR=$AUTH_DIR"
echo "  DOUYIN_FAVORITES_OWNER_ID=<你的拾思用户ID>"
