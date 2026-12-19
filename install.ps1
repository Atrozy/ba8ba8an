# Installs ba8ba8an (desktop parrots for Windows) for the current user and starts it.
#   irm https://raw.githubusercontent.com/Atrozy/ba8ba8an/main/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$rel = Invoke-RestMethod 'https://api.github.com/repos/Atrozy/ba8ba8an/releases/latest' -Headers @{ 'User-Agent' = 'ba8ba8an-install' }
$asset = $rel.assets | Where-Object { $_.name -like 'ba8ba8an-Setup-*.exe' } | Select-Object -First 1
if (-not $asset) { throw 'No installer found in the latest release.' }
$setup = Join-Path $env:TEMP $asset.name
Write-Host "Downloading $($asset.name) (about $([int]($asset.size / 1MB)) MB)..."
Invoke-WebRequest $asset.browser_download_url -OutFile $setup -UseBasicParsing
Get-Process ba8ba8an -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Host 'Installing...'
Start-Process $setup -ArgumentList '/S' -Wait
Remove-Item $setup -Force -ErrorAction SilentlyContinue
$exe = Join-Path $env:LOCALAPPDATA 'Programs\ba8ba8an\ba8ba8an.exe'
if (-not (Test-Path $exe)) { throw "Installed, but $exe was not found." }
Start-Process $exe
Write-Host 'ba8ba8an is running. Look for the cage on your taskbar and click it.'
