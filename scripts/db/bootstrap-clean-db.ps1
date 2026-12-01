<#
.SYNOPSIS
  Bootstraps a brand-new empty SQL Server database to the latest EF Core schema
  without hitting historical SQL Server cascade-path issues (20261115170022 / 20261119091411),
  and seeds __EFMigrationsHistory with all current source migrations.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ServerInstance,
    [Parameter(Mandatory = $true)]
    [string]$DatabaseName
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ($DatabaseName -ieq "ZhongWenHub_Dev") {
    throw "SAFETY_VIOLATION: bootstrap-clean-db.ps1 refuses to run against ZhongWenHub_Dev."
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$sqlFile = Join-Path $env:TEMP ("zwh-bootstrap-" + $PID + ".sql")

try {
    sqlcmd -S $ServerInstance -d master -C -Q "IF DB_ID(N'$DatabaseName') IS NULL CREATE DATABASE [$DatabaseName];" -b | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to create database $DatabaseName." }

    dotnet ef dbcontext script --project (Join-Path $repoRoot "Backend\src\Data") --startup-project (Join-Path $repoRoot "Backend\src\Api") --no-build -o $sqlFile
    if ($LASTEXITCODE -ne 0) { throw "Failed to generate DbContext script." }

    sqlcmd -S $ServerInstance -d $DatabaseName -C -I -i $sqlFile -b | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to execute DbContext schema script on $DatabaseName." }

    $migrationIds = Get-ChildItem -Path (Join-Path $repoRoot "Backend\src\Data\Persistence\Migrations") -Filter "*.cs" |
        Where-Object { $_.Name -notlike "*.Designer.cs" -and $_.Name -ne "ApplicationDbContextModelSnapshot.cs" } |
        ForEach-Object { [System.IO.Path]::GetFileNameWithoutExtension($_.Name) } |
        Sort-Object

    $values = ($migrationIds | ForEach-Object { "(N'$_', N'10.0.14')" }) -join ",`n"
    $historySql = @"
IF OBJECT_ID(N'[__EFMigrationsHistory]', N'U') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES
$values;
"@
    sqlcmd -S $ServerInstance -d $DatabaseName -C -Q $historySql -b | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to seed __EFMigrationsHistory on $DatabaseName." }

    Write-Output "BOOTSTRAP_SUCCESS: $DatabaseName initialized with $($migrationIds.Count) migrations."
}
finally {
    if (Test-Path $sqlFile) { Remove-Item $sqlFile -Force -ErrorAction SilentlyContinue }
}
