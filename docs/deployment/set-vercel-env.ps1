<#
Sets the API project's SECRET production variables on Vercel from backend/.env. The non-secret ones
(NODE_ENV, COOKIE_SECURE, UPLOAD_STORAGE, CORS_ORIGINS, ...) are set separately; see README.md.
Run it yourself from the repository root, in a terminal where you are signed in to Vercel:

  .\docs\deployment\set-vercel-env.ps1

Values are read from backend/.env and piped to `vercel env add`; nothing is printed or written elsewhere.
JWT_SECRET and CRON_SECRET are generated here. STRIPE_WEBHOOK_SECRET in backend/.env is the one of the local
Stripe CLI: replace it afterwards with the signing secret of the endpoint you add in the Stripe dashboard.
#>
$ErrorActionPreference = 'Stop'
# The Vercel CLI lives in npm's global folder, which a terminal opened before the install may not have on PATH.
$vercel = (Get-Command vercel -ErrorAction SilentlyContinue).Source
if (-not $vercel) {
  $vercel = @("$env:APPDATA\npm\vercel.cmd", "$env:ProgramFiles\nodejs\vercel.cmd") | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not (Test-Path $vercel)) { throw 'Vercel CLI not found. Run: npm i -g vercel' }
$envFile = Join-Path $PSScriptRoot '..\..\backend\.env'
$vars = @{}
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') { $vars[$Matches[1]] = $Matches[2].Trim().Trim('"') }
}
function New-Secret([int]$bytes) { -join ((1..$bytes) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) }) }
$set = [ordered]@{
  MONGODB_URI = $vars['MONGODB_URI']; STRIPE_SECRET_KEY = $vars['STRIPE_SECRET_KEY']
  STRIPE_WEBHOOK_SECRET = $vars['STRIPE_WEBHOOK_SECRET']; FX_API_KEY = $vars['FX_API_KEY']
  ADMIN_SEED_EMAIL = $vars['ADMIN_SEED_EMAIL']; ADMIN_SEED_PASSWORD = $vars['ADMIN_SEED_PASSWORD']
  JWT_SECRET = New-Secret 48; CRON_SECRET = New-Secret 24
}
Push-Location (Join-Path $PSScriptRoot '..\..\backend')
try {
  foreach ($name in $set.Keys) {
    if (-not $set[$name]) { Write-Host "skipped $name (empty in backend/.env)"; continue }
    $set[$name] | & $vercel env add $name production --force --yes | Out-Null
    Write-Host "set $name"
  }
} finally { Pop-Location }
