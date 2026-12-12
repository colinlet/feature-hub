#!/usr/bin/env bash
# Create an unsigned DMG from macos/dist/Feature Hub.app (MVP, no notarization).
set -euo pipefail

MACOS_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$MACOS_ROOT/dist"
APP="$DIST/Feature Hub.app"

if [[ ! -d "$APP" ]]; then
  echo "App missing. Run: $MACOS_ROOT/scripts/build-app.sh" >&2
  exit 1
fi

VERSION="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$APP/Contents/Info.plist" 2>/dev/null || echo "0.0.0")"
ARCH="$(uname -m)"
case "$ARCH" in
  arm64) ARCH_LABEL="arm64" ;;
  x86_64) ARCH_LABEL="x86_64" ;;
  *) ARCH_LABEL="$ARCH" ;;
esac

STAGE="$DIST/dmg-stage"
DMG_NAME="FeatureHub-${VERSION}-macos-${ARCH_LABEL}.dmg"
DMG="$DIST/$DMG_NAME"
VOL="Feature Hub"

rm -rf "$STAGE"
mkdir -p "$STAGE"
cp -R "$APP" "$STAGE/"
ln -s /Applications "$STAGE/Applications"

rm -f "$DMG"
hdiutil create \
  -volname "$VOL" \
  -srcfolder "$STAGE" \
  -ov \
  -format UDZO \
  "$DMG"

rm -rf "$STAGE"
echo "Done: $DMG"
echo "Unsigned MVP: recipients may need right-click → Open, or:"
echo "  xattr -cr \"/Applications/Feature Hub.app\""
