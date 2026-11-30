# Share ZaraiConnect for testing: starts the ML service + API on this laptop, opens a free Cloudflare
# tunnel to the API, and prints the link to send to testers (https://zaraiconnect.vercel.app/?api=...).
# The tunnel address changes every time this script runs, so send the new link each time.

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$site = 'https://zaraiconnect.vercel.app'

Write-Host 'Starting ML service and API...' -ForegroundColor Green
Start-Process cmd -ArgumentList '/k', 'cd /d "ml-service" && .venv\Scripts\python -m uvicorn app:app --host 0.0.0.0 --port 8000' -WorkingDirectory $root
Start-Process cmd -ArgumentList '/k', 'cd /d "backend" && npm run dev' -WorkingDirectory $root

Write-Host 'Waiting for the API on port 5000 (first start takes ~30 s)...'
$deadline = (Get-Date).AddMinutes(3)
do {
    Start-Sleep -Seconds 2
    try { $ok = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://localhost:5000/api/health).StatusCode -eq 200 } catch { $ok = $false }
} until ($ok -or (Get-Date) -gt $deadline)
if (-not $ok) { Write-Host 'The API did not start - check the API window for errors.' -ForegroundColor Red; Read-Host 'Press Enter to exit'; exit 1 }

$cloudflared = Join-Path $root 'tools\cloudflared.exe'
if (-not (Test-Path $cloudflared)) {
    Write-Host 'Downloading cloudflared (one time)...'
    New-Item -ItemType Directory -Force (Join-Path $root 'tools') | Out-Null
    Invoke-WebRequest -UseBasicParsing -OutFile $cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
}

Write-Host 'Opening Cloudflare tunnel...' -ForegroundColor Green
$log = Join-Path $env:TEMP 'zaraiconnect-tunnel.log'
if (Test-Path $log) { Remove-Item $log }
$tunnel = Start-Process $cloudflared -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://localhost:5000' `
    -RedirectStandardError $log -WindowStyle Hidden -PassThru

$apiUrl = $null
$deadline = (Get-Date).AddMinutes(1)
do {
    Start-Sleep -Seconds 1
    if (Test-Path $log) {
        $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
        if ($m) { $apiUrl = $m.Matches[0].Value }
    }
} until ($apiUrl -or (Get-Date) -gt $deadline)

if (-not $apiUrl) {
    Write-Host "Could not open the tunnel. Log: $log" -ForegroundColor Red
    Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue
    Read-Host 'Press Enter to exit'; exit 1
}

$share = "$site/?api=$apiUrl"
Set-Clipboard -Value $share
Write-Host ''
Write-Host '  Send this link to testers (copied to clipboard):' -ForegroundColor Yellow
Write-Host "  $share" -ForegroundColor Cyan
Write-Host ''
Write-Host '  Demo logins: farmer 03011111111 | buyer 03033333333 | admin 03000000000 (code is shown on screen)'
Write-Host '  Keep this window and the two server windows open while people are testing.'
Start-Process $share

Write-Host '  Tunnel is live. Keep it running while people are testing.'
if ([Console]::IsInputRedirected) {
    # Launched by a script/automation: Read-Host gets EOF and would kill the tunnel immediately.
    Write-Host '  No interactive console detected; the tunnel will stay open until cloudflared stops.'
    try { Wait-Process -Id $tunnel.Id -ErrorAction Stop } catch { }
} else {
    Read-Host 'Press Enter to stop sharing'
    Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue
    Write-Host 'Tunnel closed. Close the ML and API windows to stop the servers.'
}
