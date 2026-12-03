param(
    [int]$Port = 8081,
    [string]$CacheRoot = 'D:\AEGIS-BuildCache'
)

$ErrorActionPreference = 'Stop'
if ($Port -lt 1024 -or $Port -gt 65535) { throw 'Usa un puerto entre 1024 y 65535.' }
if (-not (Test-Path -LiteralPath (Split-Path -Path $CacheRoot -Qualifier))) {
    throw "La unidad para cachés no está disponible: $CacheRoot"
}
$tmpPath = Join-Path $CacheRoot 'tmp'
$npmPath = Join-Path $CacheRoot 'npm'
New-Item -ItemType Directory -Force -Path $tmpPath, $npmPath | Out-Null
$env:TEMP = $tmpPath
$env:TMP = $tmpPath
$env:npm_config_cache = $npmPath

Push-Location $PSScriptRoot
try { npx expo start --lan --port $Port }
finally { Pop-Location }
