# Builds the Expo web app with the deployed API URL and deploys it to Firebase Hosting (free).
# Requires `npx firebase-tools login` once in your own terminal.
#
# Usage:
#   .\scripts\deploy-free-frontend.ps1 -ApiUrl "https://zaraiconnect-api.onrender.com"

param(
  [Parameter(Mandatory = $true)]
  [string]$ApiUrl,

  [string]$ProjectId = 'zaraiconnect-13e2f'
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot

"Building web app with EXPO_PUBLIC_API_URL=$ApiUrl"
$env:EXPO_PUBLIC_API_URL = $ApiUrl

Push-Location (Join-Path $RepoRoot 'mobile')
try {
  npx expo export --platform web --output-dir dist
  if ($LASTEXITCODE -ne 0) { throw 'Expo web export failed.' }
} finally {
  Pop-Location
}

"Deploying mobile/dist to Firebase Hosting project $ProjectId"
Push-Location $RepoRoot
try {
  npx --yes firebase-tools@latest deploy --only hosting --project $ProjectId
  if ($LASTEXITCODE -ne 0) { throw 'Firebase Hosting deploy failed.' }
} finally {
  Pop-Location
}

"Deployed: https://$ProjectId.web.app"
