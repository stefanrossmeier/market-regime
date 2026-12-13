#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/common.sh"
require_prerequisites
require_dependencies
exec node --import tsx scripts/doctor.ts "$@"
