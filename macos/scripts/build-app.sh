#!/usr/bin/env bash
# Compile AppKit+WKWebView shell with swiftc, then assemble Feature Hub.app
set -euo pipefail

MACOS_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$MACOS_ROOT/.." && pwd)"
SRC="$MACOS_ROOT/launcher/Sources/FeatureHub"
DIST="$MACOS_ROOT/dist"
APP="$DIST/Feature Hub.app"
CONTENTS="$APP/Contents"
RESOURCES="$CONTENTS/Resources"
RUNTIME_SRC="$MACOS_ROOT/.cache/python-runtime"
BUILD_DIR="$MACOS_ROOT/.cache/launcher-build"

if ! command -v swiftc >/dev/null 2>&1; then
  echo "swiftc is required. Install full Xcode, then:" >&2
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer" >&2
  exit 1
fi

if [[ ! -x "$RUNTIME_SRC/bin/python3" ]]; then
  echo "Python runtime missing. Run: $MACOS_ROOT/scripts/bundle-python.sh" >&2
  exit 1
fi

mkdir -p "$BUILD_DIR"
LAUNCHER_BIN="$BUILD_DIR/FeatureHub"
ARCH="$(uname -m)"
# Prefer active developer SDK (Xcode). CLT-only often mismatches Swift ↔ SDK.
SDKROOT="${SDKROOT:-$(xcrun --show-sdk-path)}"
TARGET="${FEATURE_HUB_SWIFT_TARGET:-${ARCH}-apple-macosx12.0}"

echo "Compiling FeatureHub (swiftc)…"
echo "  sdk:    $SDKROOT"
echo "  target: $TARGET"

if [[ "$SDKROOT" == *CommandLineTools* ]] && [[ ! -d /Applications/Xcode.app ]]; then
  echo "Active SDK is Command Line Tools only ($SDKROOT)." >&2
  echo "AppKit/WebKit builds need full Xcode with a matching Swift/SDK pair." >&2
  echo "Install Xcode, then:" >&2
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer" >&2
  echo "  xcodebuild -runFirstLaunch" >&2
  exit 1
fi

if [[ "$SDKROOT" == *CommandLineTools* ]]; then
  echo "Warning: SDK still points at Command Line Tools. Prefer:" >&2
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer" >&2
fi

swiftc \
  -O \
  -o "$LAUNCHER_BIN" \
  "$SRC/main.swift" \
  "$SRC/ServerProcess.swift" \
  "$SRC/ShellLog.swift" \
  -sdk "$SDKROOT" \
  -target "$TARGET" \
  -framework AppKit \
  -framework WebKit

chmod +x "$LAUNCHER_BIN"

echo "Building: $APP"
rm -rf "$APP"
mkdir -p "$CONTENTS/MacOS" "$RESOURCES"

cp "$MACOS_ROOT/Info.plist" "$CONTENTS/Info.plist"
cp "$LAUNCHER_BIN" "$CONTENTS/MacOS/FeatureHub"
chmod +x "$CONTENTS/MacOS/FeatureHub"

rsync -a --delete \
  --exclude '__pycache__/' \
  --exclude '*.pyc' \
  "$ROOT/server/" "$RESOURCES/server/"

rsync -a --delete \
  --exclude 'data/tasks.json' \
  "$ROOT/web/" "$RESOURCES/web/"
mkdir -p "$RESOURCES/web/data"

rsync -a --delete \
  --exclude '.DS_Store' \
  "$ROOT/templates/" "$RESOURCES/templates/"

cp "$ROOT/hub.config.example.json" "$RESOURCES/hub.config.example.json"
rsync -a --delete "$RUNTIME_SRC/" "$RESOURCES/python/"

if [[ -f "$MACOS_ROOT/resources/AppIcon.icns" ]]; then
  cp "$MACOS_ROOT/resources/AppIcon.icns" "$RESOURCES/AppIcon.icns"
fi

find "$APP" -name '.DS_Store' -delete 2>/dev/null || true

echo "Done: $APP"
echo "Note: unsigned MVP — first launch may need right-click → Open"
