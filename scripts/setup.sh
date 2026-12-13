#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
mode="normal"
case "${1:-}" in
  "") ;;
  --skip-data) mode="skip-data" ;;
  --offline) mode="offline" ;;
  --help) printf 'Usage: ./scripts/setup.sh [--skip-data|--offline]\n'; exit 0 ;;
  *) printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || { printf 'Pass only one setup mode.\n' >&2; exit 2; }
require_prerequisites
if [[ "$mode" == "offline" ]]; then require_dependencies; else npm ci; fi
if [[ "$mode" == "normal" ]]; then npm run data:prepare; fi
if [[ "$mode" == "offline" ]]; then npm run data:prepare -- --offline; fi
printf '\nReady. Run ./scripts/start.sh, or ./scripts/verify.sh for checks.\n'
