#!/usr/bin/env bash
set -euo pipefail
REGIME_PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REGIME_PROJECT_ROOT"
require_prerequisites() {
  for tool in node npm git; do
    command -v "$tool" >/dev/null 2>&1 || { printf 'Missing %s. Install Git and Node 24+ (with npm), then retry.\n' "$tool" >&2; return 1; }
  done
  node -e 'if(Number(process.versions.node.split(".")[0])<24){console.error("Node 24 or later is required; see .nvmrc.");process.exit(1)}'
}
require_dependencies() {
  [[ -f node_modules/tsx/package.json && -f node_modules/next/package.json ]] || {
    printf 'Dependencies are missing. Run ./scripts/setup.sh --skip-data first.\n' >&2; return 1;
  }
}
