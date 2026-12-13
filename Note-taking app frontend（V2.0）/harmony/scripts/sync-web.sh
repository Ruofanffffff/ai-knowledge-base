#!/usr/bin/env bash
set -euo pipefail

FRONTEND_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$FRONTEND_DIR"

npm run build:harmony

TARGET="$FRONTEND_DIR/harmony/entry/src/main/resources/rawfile/www"
rm -rf "$TARGET"
mkdir -p "$TARGET"
cp -R "$FRONTEND_DIR/dist-harmony/." "$TARGET/"

echo "Synced Harmony web assets -> $TARGET"
