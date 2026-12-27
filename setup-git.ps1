# DeerLab repo initializer
# Run once from the repo root after installing Git for Windows:
#   pwsh -File setup-git.ps1
param(
  [string]$Message = "Initial commit: DeerLab v3.6 + 21 bug fixes + test suite"
)
$ErrorActionPreference = 'Stop'

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Error 'git not found. Install Git for Windows first (https://git-scm.com/download/win or: winget install Git.Git)'
}

git init
git branch -M main

# Local repo identity (this repo only; edit freely)
$name = git config user.name 2>$null
$email = git config user.email 2>$null
if (-not $name) { git config user.name "DeerLab" }
if (-not $email) { git config user.email "deerlab@local" }

git add .gitignore README.md docs DeerLab tests
git status --short
git commit -m $Message
Write-Host ""
Write-Host "Done. Latest commit:"
git log --oneline -1
Write-Host ""
Write-Host "To publish to a remote:"
Write-Host '  git remote add origin <your-repo-url>'
Write-Host '  git branch -M main'
Write-Host '  git push -u origin main'
