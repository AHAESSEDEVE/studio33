param(
  [switch]$WithOpenClip
)

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js >= 22.19 is required. Install Node 24 LTS: winget install OpenJS.NodeJS.LTS"
  exit 1
}

$major = [int](node -p "Number(process.versions.node.split('.')[0])")
if ($major -lt 22) {
  Write-Error "Node.js >= 22.19 is required. Upgrade Node.js and retry."
  exit 1
}

$argsList = @("scripts/setup.mjs")
if ($WithOpenClip) {
  $argsList += "--with-openclip"
}

& node @argsList
exit $LASTEXITCODE
