#!/usr/bin/env bash
# One-shot: icon → bundled Python → .app → DMG
# Usage:
#   ./macos/scripts/package.sh
#   ./macos/scripts/package.sh --skip-icon      # reuse existing AppIcon.icns
#   ./macos/scripts/package.sh --no-dmg         # stop after .app
set -euo pipefail

MACOS_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPTS="$MACOS_ROOT/scripts"
RESOURCES="$MACOS_ROOT/resources"

SKIP_ICON=0
NO_DMG=0
for arg in "$@"; do
  case "$arg" in
    --skip-icon) SKIP_ICON=1 ;;
    --no-dmg) NO_DMG=1 ;;
    -h|--help)
      cat <<'EOF'
Usage: package.sh [--skip-icon] [--no-dmg]

  (default)  regenerate icon → bundle Python → build .app → build DMG
  --skip-icon  keep existing resources/AppIcon.icns
  --no-dmg     skip DMG; leave macos/dist/Feature Hub.app only
EOF
      exit 0
      ;;
    *)
      echo "unknown option: $arg (try --help)" >&2
      exit 1
      ;;
  esac
done

step() { echo; echo "==> $*"; }

# Prefer full Xcode toolchain (CLT-only often fails AppKit / SwiftUI).
if [[ -d /Applications/Xcode.app/Contents/Developer ]]; then
  export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
fi

if [[ "$SKIP_ICON" -eq 0 ]]; then
  step "Icon: PNG + icns"
  XCODE_SWIFT="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}/Toolchains/XcodeDefault.xctoolchain/usr/bin/swift"
  if [[ ! -x "$XCODE_SWIFT" ]]; then
    echo "Xcode swift missing at $XCODE_SWIFT" >&2
    echo "Install Xcode, then: sudo xcode-select -s /Applications/Xcode.app/Contents/Developer" >&2
    exit 1
  fi
  "$XCODE_SWIFT" "$RESOURCES/generate-app-icon.swift" "$RESOURCES"
  "$RESOURCES/build-icns.sh"
else
  step "Icon: skipped (--skip-icon)"
  if [[ ! -f "$RESOURCES/AppIcon.icns" ]]; then
    echo "missing $RESOURCES/AppIcon.icns — drop --skip-icon or generate first" >&2
    exit 1
  fi
fi

step "Python runtime"
"$SCRIPTS/bundle-python.sh"

step "App bundle"
"$SCRIPTS/build-app.sh"

if [[ "$NO_DMG" -eq 0 ]]; then
  step "DMG"
  "$SCRIPTS/build-dmg.sh"
else
  step "DMG: skipped (--no-dmg)"
fi

echo
echo "Pipeline done."
echo "  app:  $MACOS_ROOT/dist/Feature Hub.app"
if [[ "$NO_DMG" -eq 0 ]]; then
  ls -1 "$MACOS_ROOT/dist"/*.dmg 2>/dev/null | sed 's/^/  dmg:  /' || true
fi
echo "Unsigned: xattr -cr \"$MACOS_ROOT/dist/Feature Hub.app\""
