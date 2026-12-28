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

exec node "$ROOT_DIR/scripts/setup.mjs" "$@"
