#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
[[ $# -eq 0 ]] || { printf 'Usage: ./scripts/verify.sh\n' >&2; exit 2; }
require_prerequisites
require_dependencies
npm run check
npm run build
npm run smoke
