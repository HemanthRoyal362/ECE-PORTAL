#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="/home/ece-hod-office/ECE-RKV"
BACKEND_DIR="${PROJECT_ROOT}/backend"

# Load nvm when available so npm/node work under systemd user services.
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "${NVM_DIR}/nvm.sh" ]; then
  # shellcheck disable=SC1090
  . "${NVM_DIR}/nvm.sh"
  nvm use --silent default >/dev/null 2>&1 || true
fi

cd "${BACKEND_DIR}"
exec npm start
