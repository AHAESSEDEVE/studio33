#!/usr/bin/env bash
set -euo pipefail

# Estúdio 33 — One-command installer for Linux & macOS
# Usage:
#   ./install.sh
#   ./install.sh --with-openclip

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js >= 22.19 is required. Install Node 24 LTS from https://nodejs.org/" >&2
  exit 1
fi

NODE_MAJOR="$(node -p "Number(process.versions.node.split('.')[0])")"
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "ERROR: Node.js >= 22.19 is required (found v$(node -p process.versions.node))." >&2
  exit 1
fi

if [ "$(uname -s)" = "Darwin" ] && ! command -v ffmpeg >/dev/null 2>&1; then
  echo "NOTE (macOS): FFmpeg not found on PATH." >&2
  if command -v brew >/dev/null 2>&1; then
    echo "  Recommended: brew install ffmpeg   (see docs/MACOS_SETUP.md for libass & Chromium tips)" >&2
  else
    echo "  Install Homebrew from https://brew.sh then run: brew install ffmpeg" >&2
  fi
fi

exec node "$ROOT_DIR/scripts/setup.mjs" "$@"
