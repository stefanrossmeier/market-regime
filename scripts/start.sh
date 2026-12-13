#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -d node_modules ]]; then npm ci; fi
if [[ ! -f "${REGIME_DATA_DIR:-data}/current.json" ]]; then npm run update; fi
# Upgrade a retained workbench snapshot from its exact bronze inputs.
if ! node --import tsx --input-type=module -e 'import {readDashboard} from "./src/lib/storage.ts"; await readDashboard();' >/dev/null 2>&1; then
  npm run rebuild
fi
npm run build
exec npm run start -- --port "${PORT:-3000}"
