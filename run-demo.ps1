$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    New-Item -ItemType Directory -Force work/demo | Out-Null
    dotnet run --project dotnet/Aegis.Demo -- work/demo/csharp-events.json
    if ($LASTEXITCODE -ne 0) { throw "C# demo failed" }
    & ./.venv/Scripts/python.exe -m aegis.demo work/demo/csharp-events.json
    if ($LASTEXITCODE -ne 0) { throw "Python demo failed" }
} finally {
    Pop-Location
}
