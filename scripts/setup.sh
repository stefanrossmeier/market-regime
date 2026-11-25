#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
printf '\nReady. Start with ./scripts/start.sh\n'
