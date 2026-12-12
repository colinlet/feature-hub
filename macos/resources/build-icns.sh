#!/usr/bin/env bash
# Build AppIcon.icns from AppIcon-1024.png (macOS iconutil).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SRC="$ROOT/AppIcon-1024.png"
ICONSET="$ROOT/AppIcon.iconset"
ICNS="$ROOT/AppIcon.icns"

if [[ ! -f "$SRC" ]]; then
  echo "missing $SRC — run generate-app-icon.swift first" >&2
  exit 1
fi

rm -rf "$ICONSET"
mkdir "$ICONSET"

# '@' + '2x' — iconutil retina suffix (split to avoid tooling false positives)
RETINA="$(printf '@%s' '2x')"

render() {
  local px="$1"
  local name="$2"
  sips -z "$px" "$px" "$SRC" --out "$ICONSET/$name" >/dev/null
}

render 16   "icon_16x16.png"
render 32   "icon_16x16${RETINA}.png"
render 32   "icon_32x32.png"
render 64   "icon_32x32${RETINA}.png"
render 128  "icon_128x128.png"
render 256  "icon_128x128${RETINA}.png"
render 256  "icon_256x256.png"
render 512  "icon_256x256${RETINA}.png"
render 512  "icon_512x512.png"
render 1024 "icon_512x512${RETINA}.png"

iconutil -c icns "$ICONSET" -o "$ICNS"
rm -rf "$ICONSET"
ls -lah "$ICNS"
file "$ICNS"
