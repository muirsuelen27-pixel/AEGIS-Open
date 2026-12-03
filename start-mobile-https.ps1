param(
    [Parameter(Mandatory = $true)][string]$BindAddress,
    [Parameter(Mandatory = $true)][string]$TlsCert,
    [Parameter(Mandatory = $true)][string]$TlsKey,
    [int]$Port = 8443
)

$ErrorActionPreference = 'Stop'
if ($BindAddress -notmatch '^[0-9a-zA-Z.:-]+$') { throw 'La dirección de escucha no es válida.' }
if ($Port -lt 1024 -or $Port -gt 65535) { throw 'Usa un puerto entre 1024 y 65535.' }
$certPath = (Resolve-Path -LiteralPath $TlsCert).Path
$keyPath = (Resolve-Path -LiteralPath $TlsKey).Path
$pythonPath = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) { throw 'No se encontró el entorno Python .venv de AEGIS.' }

Push-Location $PSScriptRoot
try {
    & $pythonPath -m aegis.web --host $BindAddress --port $Port `
        --tls-cert $certPath --tls-key $keyPath --enable-mobile-api
} finally { Pop-Location }
