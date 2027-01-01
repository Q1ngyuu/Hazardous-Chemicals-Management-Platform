$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $projectRoot ".env"
if (-not (Test-Path -LiteralPath $envFile)) {
  throw "未找到 .env 文件：$envFile"
}

$line = Get-Content -LiteralPath $envFile |
  Where-Object { $_ -match '^CRON_SECRET=' } |
  Select-Object -First 1
if (-not $line) {
  throw "未配置 CRON_SECRET"
}

$secret = $line.Substring("CRON_SECRET=".Length).Trim()
if (-not $secret) {
  throw "CRON_SECRET 为空"
}

$baseUrl = if ($env:LAB_CHEM_BASE_URL) {
  $env:LAB_CHEM_BASE_URL.TrimEnd("/")
} else {
  "http://localhost:3000"
}

$result = Invoke-RestMethod `
  -Method Post `
  -Uri "$baseUrl/api/cron/warnings" `
  -Headers @{ Authorization = "Bearer $secret" }

$result | ConvertTo-Json -Compress
