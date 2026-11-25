#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -d node_modules ]]; then npm ci; fi
if [[ ! -f "${REGIME_DATA_DIR:-data}/current.json" ]]; then npm run update; fi
npm run build
exec npm run start -- --port "${PORT:-3000}"
