#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_DIR="$(cd "$PROJECT_DIR/../Note-taking app frontend（V2.0）" && pwd)"
cd "$FRONTEND_DIR"

npm run build:harmony

TARGET="$PROJECT_DIR/entry/src/main/resources/rawfile/www"
rm -rf "$TARGET"
mkdir -p "$TARGET"
cp -R "$FRONTEND_DIR/dist-harmony/." "$TARGET/"

echo "Synced Harmony web assets -> $TARGET"
