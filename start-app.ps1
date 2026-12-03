$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path frontend/dist/index.html)) {
        throw "Compila primero: cd frontend; npm ci; npm run build"
    }
    & ./start-https.ps1
} finally { Pop-Location }
