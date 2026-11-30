# Creates a clean upload folder for a free Hugging Face Docker Space.
# Usage:
#   .\scripts\prepare-ml-space.ps1
#   .\scripts\prepare-ml-space.ps1 -SpaceRemote "https://huggingface.co/spaces/USERNAME/zaraiconnect-ml" -Push

param(
  [string]$SpaceRemote = '',
  [switch]$Push
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$Source = Join-Path $RepoRoot 'ml-service'
$Destination = Join-Path $RepoRoot '.deploy\ml-space'

if (Test-Path -LiteralPath $Destination) {
  Remove-Item -LiteralPath $Destination -Recurse -Force
}
New-Item -ItemType Directory -Path $Destination -Force | Out-Null

foreach ($file in @('app.py', 'labels.json', 'reference.json', 'requirements.space.txt')) {
  Copy-Item -LiteralPath (Join-Path $Source $file) -Destination (Join-Path $Destination $file) -Force
}
Copy-Item -LiteralPath (Join-Path $Source 'zarai_ml') -Destination (Join-Path $Destination 'zarai_ml') -Recurse -Force
Copy-Item -LiteralPath (Join-Path $Source 'models') -Destination (Join-Path $Destination 'models') -Recurse -Force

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
      git push -u -f space HEAD:main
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
