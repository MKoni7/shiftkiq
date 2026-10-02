# Start the latest local Shiftkiq: rebuild the web app if its sources changed, stop any Shiftkiq
# already on port 9050 (including old copies, e.g. in Downloads), start "Start Shiftkiq.bat" from
# this repo in its own window, and open the app in a new Chrome window.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\start-local.ps1 [-Rebuild] [-NoBrowser]
#
# Used by the /shiftkiq Claude Code skill.
param(
    [switch]$Rebuild,    # build the web app even if it looks up to date
    [switch]$NoBrowser   # don't open Chrome
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'frontend'
$port = 9050

# 1. Rebuild the web app when anything it is built from is newer than the last build.
$built = Join-Path $frontend 'dist\index.html'
$sources = @(
    Get-ChildItem (Join-Path $frontend 'src') -Recurse -File
    Get-Item (Join-Path $frontend 'index.html'), (Join-Path $frontend 'tailwind.config.js'), (Join-Path $frontend 'package.json')
    Get-Item (Join-Path $root 'design-system\tailwind.preset.js') -ErrorAction SilentlyContinue
)
$newest = ($sources | Measure-Object LastWriteTime -Maximum).Maximum
if ($Rebuild -or -not (Test-Path $built) -or (Get-Item $built).LastWriteTime -lt $newest) {
    Write-Host 'Building the web app (sources changed since the last build)...'
    Push-Location $frontend
    try {
        if (-not (Test-Path 'node_modules')) { npm install --no-audit --no-fund }
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Web app build failed; fix the errors above and try again.' }
    } finally { Pop-Location }
} else {
    Write-Host 'Web app build is up to date.'
}

# 2. Stop whatever Shiftkiq is already running, so the new one can take the port.
#    Only the server on our port (and its venv launcher parent), never other apps' uvicorn processes.
foreach ($conn in @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($conn.OwningProcess)"
    if (-not $p -or $p.CommandLine -notmatch 'uvicorn') { continue }
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)"
    if ($parent -and $parent.CommandLine -match 'uvicorn') { Stop-Process -Id $parent.ProcessId -Force -ErrorAction SilentlyContinue }
    Write-Host "Stopping running Shiftkiq server (pid $($p.ProcessId))"
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 500
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -match 'Start Shiftkiq\.bat' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if ($listener) { throw "Port $port is still in use by pid $($listener[0].OwningProcess); close that program and try again." }

# 3. Start the launcher from this repo in its own window (close that window to stop the app).
$env:SHIFTKIQ_NO_BROWSER = '1'
Start-Process -FilePath (Join-Path $root 'Start Shiftkiq.bat') -WorkingDirectory $root
Write-Host "Starting Shiftkiq from $root ..."

# 4. Wait until it answers (first run sets up Python, which takes longer), then open Chrome.
$url = "http://localhost:$port/login"
# Check 127.0.0.1 directly: the server only listens on IPv4, and Windows PowerShell tries ::1 first for "localhost".
$probe = "http://127.0.0.1:$port/login"
$deadline = (Get-Date).AddMinutes(5)
do {
    Start-Sleep -Seconds 1
    try { $ok = (Invoke-WebRequest $probe -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch { $ok = $false }
} until ($ok -or (Get-Date) -gt $deadline)
if (-not $ok) { throw "Shiftkiq didn't start within 5 minutes; check the 'Shiftkiq - local demo' window for errors." }
Write-Host "Shiftkiq is running at $url"

if (-not $NoBrowser) {
    $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
                "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($chrome) { Start-Process $chrome -ArgumentList '--new-window', $url } else { Start-Process $url }
}
