# DeerLab browser regression runner
# Prereq: local HTTP server running (default http://127.0.0.1:8123, see tests/README.md)
# Usage:  pwsh -File tests/browser/run.ps1
# Output: _audit/dumps-browser/*.html (page dumps); then run verify.js
$edgeCandidates = @(
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
)
$edge = $edgeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'No Edge or Chrome found; edit $edgeCandidates in this script' }

$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path))
$audit = Join-Path $root '_audit'
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) { $node = $node.Source }
else {
  $node = 'node'
  if (-not (Test-Path $node)) { throw 'node not found; install Node.js or edit the path in this script' }
}
& $node (Join-Path $PSScriptRoot 'build-cases.js')
$urls = @(Get-Content (Join-Path $audit 'urls.txt') -Encoding UTF8)
$outDir = Join-Path $audit 'dumps-browser'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$prof = Join-Path $audit 'edge-profile-browser'
$flags = @('--headless=new', '--disable-gpu', '--disable-crash-reporter', '--noerrdialogs')

for ($i = 0; $i -lt $urls.Count; $i++) {
  $out = Join-Path $outDir ("{0}.html" -f ($i + 1))
  # Edge writes benign EDGE_IDENTITY noise to stderr; drop it without treating it as an error
  $null = & $edge @flags --user-data-dir="$prof" --window-size=1400,900 --virtual-time-budget=30000 --dump-dom $urls[$i] 2>$null | Out-File -FilePath $out -Encoding utf8
  Write-Host ("{0}/{1} {2} bytes" -f ($i + 1), $urls.Count, (Get-Item $out).Length)
}
Write-Host "Dumps written; run: node tests/browser/verify.js"
