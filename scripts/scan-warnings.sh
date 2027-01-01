#!/usr/bin/env bash
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${PROJECT_ROOT}/.env"
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "未找到 .env 文件：${ENV_FILE}" >&2
  exit 1
fi

SECRET="$(grep -E '^CRON_SECRET=' "${ENV_FILE}" | head -n 1 | cut -d= -f2- | tr -d '\r' || true)"
if [[ -z "${SECRET}" ]]; then
  echo "CRON_SECRET 未配置" >&2
  exit 1
fi

BASE_URL="${LAB_CHEM_BASE_URL:-http://localhost:3000}"
curl -fsS -X POST \
  -H "Authorization: Bearer ${SECRET}" \
  "${BASE_URL%/}/api/cron/warnings"
