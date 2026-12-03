$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    if (-not (Test-Path work/tls/localhost.pem)) {
        & ./.venv/Scripts/python.exe -m aegis.tls
        if ($LASTEXITCODE -ne 0) { throw "No se pudo generar el certificado local." }
    }
    & ./.venv/Scripts/python.exe -m aegis.web --port 8443 --tls-cert work/tls/localhost.pem --tls-key work/tls/localhost-key.pem
} finally { Pop-Location }
