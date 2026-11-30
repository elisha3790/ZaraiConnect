# Deploys ZaraiConnect backend + ML service to Google Cloud Run in a Firebase/GCP project.
# Secrets are read from backend/.env and stored in Google Secret Manager. Nothing is printed.
#
# Usage:
#   .\scripts\deploy-cloud-run.ps1 -ProjectId "your-firebase-project-id" -Region "asia-south1"
#   .\scripts\deploy-cloud-run.ps1 -ProjectId "your-firebase-project-id" -FrontendUrl "https://your-app.vercel.app"

param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectId,

  [string]$Region = 'asia-south1',

  # Set after the Vercel frontend exists. Leave empty for the first deploy.
  [string]$FrontendUrl = '',

  # Use when secrets already exist and you only want to redeploy the services.
  [switch]$SkipSecretUpdate
)

$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$EnvPath = Join-Path $RepoRoot 'backend\.env'

function Get-GcloudPath {
  $cmd = Get-Command gcloud -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  $candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'),
    'C:\Program Files (x86)\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd',
    'C:\Program Files\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd',
    '/usr/local/bin/gcloud'
  )
  $found = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  if (-not $found) {
    throw 'gcloud was not found. Install Google Cloud SDK: https://cloud.google.com/sdk/docs/install'
  }
  return $found
}

$GcloudPath = Get-GcloudPath

function Invoke-Gcloud {
  param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$GcloudArgs
  )
  & $GcloudPath @GcloudArgs
  if ($LASTEXITCODE -ne 0) {
    throw "gcloud command failed (exit $LASTEXITCODE): $($GcloudArgs -join ' ')"
  }
}

function Read-DotEnv {
  param([string]$Path)

  $result = @{}
  foreach ($raw in Get-Content -LiteralPath $Path) {
    $line = $raw.Trim()
    if (-not $line -or $line.StartsWith('#')) { continue }

    $index = $line.IndexOf('=')
    if ($index -lt 1) { continue }

    $key = $line.Substring(0, $index).Trim()
    $value = $line.Substring($index + 1).Trim()

    if ($value.Length -ge 2 -and (
      ($value.StartsWith('"') -and $value.EndsWith('"')) -or
      ($value.StartsWith("'") -and $value.EndsWith("'"))
    )) {
      $value = $value.Substring(1, $value.Length - 2)
    }

    $result[$key] = $value
  }
  return $result
}

function Set-GcloudSecret {
  param(
    [string]$Name,
    [string]$Value
  )

  $tempFile = Join-Path ([System.IO.Path]::GetTempPath()) "zc-$Name-$([guid]::NewGuid().ToString('N')).txt"
  try {
    [System.IO.File]::WriteAllText($tempFile, $Value, (New-Object System.Text.UTF8Encoding($false)))
    $existing = & $GcloudPath secrets describe $Name --project $ProjectId 2>$null
    if ($LASTEXITCODE -eq 0) {
      Invoke-Gcloud secrets versions add $Name --data-file=$tempFile --project $ProjectId | Out-Null
    } else {
      Invoke-Gcloud secrets create $Name --data-file=$tempFile --replication-policy=automatic --project $ProjectId | Out-Null
    }
  } finally {
    Remove-Item -LiteralPath $tempFile -Force -ErrorAction SilentlyContinue
  }
}

function Get-ServiceUrl {
  param([string]$Service)
  $url = & $GcloudPath run services describe $Service --region $Region --format='value(status.url)' --project $ProjectId
  if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($url)) {
    throw "Could not read the URL of $Service"
  }
  return $url.Trim()
}

if (-not (Test-Path -LiteralPath $EnvPath)) {
  throw "backend/.env was not found at $EnvPath"
}

$envMap = Read-DotEnv -Path $EnvPath
$requiredSecrets = @(
  'MONGO_URI',
  'JWT_SECRET',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_VERIFY_SERVICE_SID'
)

foreach ($key in $requiredSecrets) {
  if ([string]::IsNullOrWhiteSpace($envMap[$key])) {
    throw "$key is empty in backend/.env. Fill it in and rerun this script."
  }
}

$activeAccount = & $GcloudPath auth list --filter=status:ACTIVE --format='value(account)' 2>$null
if ([string]::IsNullOrWhiteSpace($activeAccount)) {
  throw 'No active gcloud login. Run "gcloud auth login" in your own terminal, then rerun this script.'
}
"Using GCP account: $($activeAccount.Trim())"

Invoke-Gcloud config set project $ProjectId | Out-Null
Invoke-Gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --project $ProjectId | Out-Null

if (-not $SkipSecretUpdate) {
  foreach ($name in $requiredSecrets) {
    Set-GcloudSecret -Name $name -Value $envMap[$name]
    "Stored secret: $name"
  }
}

$projectNumber = (& $GcloudPath projects describe $ProjectId --format='value(projectNumber)' --project $ProjectId).Trim()
$computeSa = "$projectNumber-compute@developer.gserviceaccount.com"
foreach ($name in $requiredSecrets) {
  Invoke-Gcloud secrets add-iam-policy-binding $name --member="serviceAccount:$computeSa" --role='roles/secretmanager.secretAccessor' --project $ProjectId | Out-Null
}
"Secret access granted to: $computeSa"

"Deploying ML service to $Region ..."
Invoke-Gcloud run deploy zaraiconnect-ml `
  --source (Join-Path $RepoRoot 'ml-service') `
  --region $Region `
  --platform managed `
  --port 8000 `
  --memory 4Gi `
  --cpu 2 `
  --min-instances 1 `
  --max-instances 3 `
  --allow-unauthenticated `
  --project $ProjectId | Out-Null

$mlUrl = Get-ServiceUrl -Service 'zaraiconnect-ml'
"ML_URL=$mlUrl"

$apiEnvVars = "NODE_ENV=production,PORT=5000,SEED=false,OTP_PROVIDER=verify,OTP_EXPOSE=false,ML_SERVICE_URL=$mlUrl"
if (-not [string]::IsNullOrWhiteSpace($FrontendUrl)) {
  $apiEnvVars += ",CORS_ORIGIN=$FrontendUrl"
}

"Deploying API service to $Region ..."
Invoke-Gcloud run deploy zaraiconnect-api `
  --source (Join-Path $RepoRoot 'backend') `
  --region $Region `
  --platform managed `
  --port 5000 `
  --memory 1Gi `
  --cpu 1 `
  --min-instances 1 `
  --max-instances 5 `
  --session-affinity `
  --allow-unauthenticated `
  --set-env-vars $apiEnvVars `
  --set-secrets 'MONGO_URI=MONGO_URI:latest,JWT_SECRET=JWT_SECRET:latest,TWILIO_ACCOUNT_SID=TWILIO_ACCOUNT_SID:latest,TWILIO_AUTH_TOKEN=TWILIO_AUTH_TOKEN:latest,TWILIO_VERIFY_SERVICE_SID=TWILIO_VERIFY_SERVICE_SID:latest' `
  --project $ProjectId | Out-Null

$apiUrl = Get-ServiceUrl -Service 'zaraiconnect-api'

$finalEnvVars = "NODE_ENV=production,PORT=5000,SEED=false,OTP_PROVIDER=verify,OTP_EXPOSE=false,ML_SERVICE_URL=$mlUrl,PUBLIC_URL=$apiUrl"
if (-not [string]::IsNullOrWhiteSpace($FrontendUrl)) {
  $finalEnvVars += ",CORS_ORIGIN=$FrontendUrl"
}
Invoke-Gcloud run services update zaraiconnect-api `
  --region $Region `
  --set-env-vars $finalEnvVars `
  --project $ProjectId | Out-Null

"API_URL=$apiUrl"

$mlHealth = Invoke-RestMethod -Uri "$mlUrl/health" -TimeoutSec 30
$apiHealth = Invoke-RestMethod -Uri "$apiUrl/api/health" -TimeoutSec 30
"ML health: $($mlHealth.status)"
"API health: $($apiHealth.status); ML from API: $($apiHealth.ml.status)"

if ([string]::IsNullOrWhiteSpace($FrontendUrl)) {
  "`nNext: deploy the frontend to Vercel with EXPO_PUBLIC_API_URL=$apiUrl"
  "Then rerun this script with -FrontendUrl 'https://your-app.vercel.app' to lock down CORS."
} else {
  "`nCORS_ORIGIN=$FrontendUrl"
}

"Done."
