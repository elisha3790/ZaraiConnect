# Creates a clean upload folder for a free Hugging Face Docker Space.
# Usage:
#   .\scripts\prepare-ml-space.ps1
#   .\scripts\prepare-ml-space.ps1 -SpaceRemote "https://huggingface.co/spaces/USERNAME/zaraiconnect-ml" -Push

param(
  [string]$SpaceRemote = '',
  [string]$LeafGatePath = $env:DISEASE_LEAF_GATE_PATH,
  [string]$OutputDirectory = '',
  [switch]$Push
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Source = Join-Path $RepoRoot 'ml-service'
$Destination = if ($OutputDirectory) { [IO.Path]::GetFullPath($OutputDirectory) } else { Join-Path $RepoRoot '.deploy\ml-space' }
$ModelPath = Join-Path $Source 'models\disease_model.keras'
$LeafGate = if ($LeafGatePath) { $LeafGatePath } else { Join-Path $Source 'models\disease_leaf_gate.npz' }
if (-not (Test-Path -LiteralPath $LeafGate -PathType Leaf)) {
  throw 'The leaf validator is required. Set -LeafGatePath to the reviewed disease_leaf_gate.npz artifact.'
}

$Python = Join-Path $Source '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $Python -PathType Leaf)) { throw 'The existing ML virtual environment is required to verify the validator.' }
& $Python -B -c 'import hashlib, numpy as np, sys; model, gate = sys.argv[1:]; expected = hashlib.sha256(open(model, ''rb'').read()).hexdigest(); a = np.load(gate, allow_pickle=False); assert a[''version''].item() == 1 and a[''model_sha256''].item() == expected, ''Leaf validator does not match disease model weights''' $ModelPath $LeafGate
if ($LASTEXITCODE -ne 0) { throw 'The validator could not be verified. Deployment staging stopped.' }

if (Test-Path -LiteralPath $Destination) {
  throw 'This output location already exists. Choose a new -OutputDirectory.'
}
New-Item -ItemType Directory -Path $Destination -Force | Out-Null

foreach ($file in @('app.py', 'labels.json', 'reference.json', 'requirements.space.txt')) {
  Copy-Item -LiteralPath (Join-Path $Source $file) -Destination (Join-Path $Destination $file) -Force
}
New-Item -ItemType Directory -Path (Join-Path $Destination 'zarai_ml') | Out-Null
Get-ChildItem -LiteralPath (Join-Path $Source 'zarai_ml') -File -Filter '*.py' | Copy-Item -Destination (Join-Path $Destination 'zarai_ml')
# Only the live model files: local backups (*.prev) and anything else stay behind.
New-Item -ItemType Directory -Path (Join-Path $Destination 'models') | Out-Null
foreach ($file in @('disease_model.keras', 'disease_labels.json', 'disease_leaf_gate.npz', 'price_model.joblib')) {
  $from = Join-Path $Source "models\$file"
  if (Test-Path -LiteralPath $from -PathType Leaf) { Copy-Item -LiteralPath $from -Destination (Join-Path $Destination "models\$file") -Force }
}
if ((Resolve-Path -LiteralPath $LeafGate).Path -ne (Join-Path $Source 'models\disease_leaf_gate.npz')) {
  Copy-Item -LiteralPath $LeafGate -Destination (Join-Path $Destination 'models\disease_leaf_gate.npz') -Force
}

# Hugging Face Spaces require these exact names at the Space root.
Copy-Item -LiteralPath (Join-Path $Source 'Dockerfile.space') -Destination (Join-Path $Destination 'Dockerfile') -Force
Copy-Item -LiteralPath (Join-Path $Source 'SPACE_README.md') -Destination (Join-Path $Destination 'README.md') -Force

"ML Space bundle ready: $Destination"
"Upload the folder contents to your Hugging Face Space, or push it with git."

if ($SpaceRemote) {
  Push-Location $Destination
  try {
    git init | Out-Null
    git remote remove space 2>$null
    git remote add space $SpaceRemote
    git add -A
    git commit -m "ZaraiConnect ML service for Hugging Face Spaces" | Out-Null

    if ($Push) {
      git push -u space HEAD:main
      "Pushed to: $SpaceRemote"
    } else {
      "Remote added. To publish:"
      "  cd `"$Destination`""
      "  git push -u -f space HEAD:main"
    }
  } finally {
    Pop-Location
  }
}
