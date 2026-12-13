#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
mode="normal"
case "${1:-}" in
  "") ;;
  --offline) mode="offline" ;;
  --help) printf 'Usage: ./scripts/start.sh [--offline]\nSet PORT to choose a loopback port (default 3000).\n'; exit 0 ;;
  *) printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || exit 2
require_prerequisites
if [[ "$mode" == "offline" ]]; then require_dependencies;
elif [[ ! -f node_modules/tsx/package.json || ! -f node_modules/next/package.json ]]; then npm ci; fi
if [[ "$mode" == "offline" ]]; then npm run data:prepare -- --offline;
else npm run data:prepare; fi
npm run build
exec npm run start -- --port "${PORT:-3000}"
