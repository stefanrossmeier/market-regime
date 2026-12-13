#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ ! -d node_modules ]]; then npm ci; fi
npm run data:init
DATA_PATH="$(node --import tsx --input-type=module -e 'import {dataRoot} from "./src/lib/config.ts"; console.log(dataRoot());')"
if [[ ! -f "$DATA_PATH/current.json" ]]; then npm run update; fi
# Upgrade a retained workbench snapshot from its exact bronze inputs.
if ! node --import tsx --input-type=module -e 'import {readDashboard} from "./src/lib/storage.ts"; await readDashboard();' >/dev/null 2>&1; then
  npm run rebuild
fi
npm run build
exec npm run start -- --port "${PORT:-3000}"
