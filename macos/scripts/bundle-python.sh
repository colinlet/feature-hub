#!/usr/bin/env bash
# Download python-build-standalone into macos/.cache/python-runtime (host arch).
set -euo pipefail

MACOS_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE="$MACOS_ROOT/.cache"
RUNTIME="$CACHE/python-runtime"

# Pin for reproducible builds. Bump intentionally.
# Asset names: https://github.com/astral-sh/python-build-standalone/releases
PY_VERSION="${FEATURE_HUB_PY_VERSION:-3.12.16}"
# Release tag on astral-sh/python-build-standalone (override if 404)
PBS_TAG="${FEATURE_HUB_PBS_TAG:-20261211}"

# Map uname -m → python-build-standalone arch label
if [[ -n "${FEATURE_HUB_PY_ARCH:-}" ]]; then
  ARCH="$FEATURE_HUB_PY_ARCH"
else
  case "$(uname -m)" in
    arm64|aarch64) ARCH="aarch64" ;;
    x86_64) ARCH="x86_64" ;;
    *)
      echo "unsupported arch: $(uname -m) (set FEATURE_HUB_PY_ARCH)" >&2
      exit 1
      ;;
  esac
fi

# Filename pattern follows python-build-standalone install_only builds.
# If download 404s, check https://github.com/astral-sh/python-build-standalone/releases
TARBALL="cpython-${PY_VERSION}+${PBS_TAG}-${ARCH}-apple-darwin-install_only.tar.gz"
URL="https://github.com/astral-sh/python-build-standalone/releases/download/${PBS_TAG}/${TARBALL}"

mkdir -p "$CACHE"

if [[ -x "$RUNTIME/bin/python3" ]]; then
  echo "python runtime already present: $RUNTIME"
  "$RUNTIME/bin/python3" -c 'import sys; print(sys.version)'
  exit 0
fi

ARCHIVE="$CACHE/$TARBALL"
if [[ ! -f "$ARCHIVE" ]]; then
  echo "Downloading $URL"
  curl -fL --retry 3 -o "$ARCHIVE.partial" "$URL"
  mv "$ARCHIVE.partial" "$ARCHIVE"
fi

rm -rf "$RUNTIME"
mkdir -p "$RUNTIME"
echo "Extracting to $RUNTIME"
tar -xzf "$ARCHIVE" -C "$RUNTIME" --strip-components 1

if [[ ! -x "$RUNTIME/bin/python3" ]]; then
  echo "extract failed: bin/python3 missing under $RUNTIME" >&2
  exit 1
fi

"$RUNTIME/bin/python3" -c 'import http.server, json, pathlib; print("ok", __import__("sys").version)'
echo "Bundled Python ready: $RUNTIME"
