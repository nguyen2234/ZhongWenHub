<#
.SYNOPSIS
    Mandatory EF Core migration deployment wrapper with RF02 duplicate-key preflight.
.DESCRIPTION
    1. Runs read-only duplicate preflight for units(CourseId, UnitNumber) and lessons(CourseId, LessonNumber).
    2. Prints full duplicate key groups and all related records if any duplicates exist.
    3. Aborts with exit code 1 before invoking `dotnet ef database update` if duplicates are found.
    4. Applies pending EF Core migrations only when preflight passes.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ConnectionString,

    [switch]$PreflightOnly
)

$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$preflightSqlPath = Join-Path $PSScriptRoot "preflight-rf02-duplicates.sql"

if (-not (Test-Path $preflightSqlPath)) {
    Write-Error "Preflight SQL script not found: $preflightSqlPath"
    exit 1
}

if (-not $env:DOTNET_ROOT -and (Test-Path "C:\Program Files\dotnet")) {
    $env:DOTNET_ROOT = "C:\Program Files\dotnet"
}

Write-Host "=== Running RF02 Duplicate Key Preflight (Read-Only) ===" -ForegroundColor Cyan

$sqlText = Get-Content -Path $preflightSqlPath -Raw -Encoding UTF8
$conn = New-Object System.Data.SqlClient.SqlConnection($ConnectionString)
try {
    $conn.Open()
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $sqlText
    $reader = $cmd.ExecuteReader()
    $rsIndex = 0
    do {
        $rsIndex++
        if ($reader.HasRows) {
            Write-Host "-- ResultSet $rsIndex --" -ForegroundColor Yellow
            $cols = 0..($reader.FieldCount - 1) | ForEach-Object { $reader.GetName($_) }
            Write-Host ($cols -join " | ")
            while ($reader.Read()) {
                $vals = 0..($reader.FieldCount - 1) | ForEach-Object {
                    if ($reader.IsDBNull($_)) { "NULL" } else { [string]$reader.GetValue($_) }
                }
                Write-Host ($vals -join " | ")
            }
        }
    } while ($reader.NextResult())
    $reader.Close()
}
catch {
    Write-Error "RF02 preflight blocked migration: $($_.Exception.Message)"
    exit 1
}
finally {
    $conn.Dispose()
}

Write-Host "=== RF02 Preflight PASSED ===" -ForegroundColor Green

if ($PreflightOnly) {
    exit 0
}

Write-Host "=== Applying EF Core Migrations ===" -ForegroundColor Cyan
dotnet ef database update `
    --project (Join-Path $repoRoot "Backend\src\Data\ZhongWenHub.Data.csproj") `
    --startup-project (Join-Path $repoRoot "Backend\src\Api\ZhongWenHub.Api.csproj") `
    --connection $ConnectionString

if ($LASTEXITCODE -ne 0) {
    Write-Error "dotnet ef database update failed with exit code $LASTEXITCODE."
    exit $LASTEXITCODE
}

Write-Host "=== Migrations Applied Successfully ===" -ForegroundColor Green
