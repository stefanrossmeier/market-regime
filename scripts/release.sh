#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
case "${1:-}" in ""|--draft) ;; --help) printf 'Usage: ./scripts/release.sh [--draft]\nDefault: verify and package source locally. --draft: also tag, push the tag, and create a GitHub draft release.\n'; exit 0 ;; *) exit 2 ;; esac
[[ $# -le 1 ]] || exit 2
require_prerequisites
require_dependencies
[[ -z "$(git status --porcelain)" ]] || { printf 'Commit or discard source changes before preparing a release.\n' >&2; exit 1; }
./scripts/verify.sh
exec node --import tsx scripts/package-release.ts "$@"
