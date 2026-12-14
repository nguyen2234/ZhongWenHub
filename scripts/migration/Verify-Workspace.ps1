<#
.SYNOPSIS
    Verifies ZhongWenHub workspace readiness after migration without running full regression or Playwright.
.DESCRIPTION
    Checks Git branch/HEAD, bundle SHA-256 (optional), tool versions, FE/BE dependencies,
    environment files, existence of required User Secrets keys (without printing values),
    restored upload/asset checksums, and Frontend/Backend build capability.
#>
[CmdletBinding()]
param(
    [string]$WorkspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
    [string]$BundlePath = '',
    [string]$ManifestPath = '',
    [switch]$SkipBuilds
)

$ErrorActionPreference = 'Stop'

$checks = New-Object System.Collections.Generic.List[object]
function Add-Check($Name, $Ok, $Detail) {
    $checks.Add([pscustomobject]@{ Check = $Name; Status = $(if ($Ok) { 'PASS' } else { 'FAIL' }); Detail = $Detail })
}

# 1. Git branch & HEAD
Push-Location $WorkspaceRoot
try {
    $branch = (git rev-parse --abbrev-ref HEAD).Trim()
    $head = (git rev-parse HEAD).Trim()
    Add-Check 'GitBranchAndHead' ($branch -eq 'feature/course-unification' -and $head.Length -ge 7) "$branch @ $head"
} finally {
    Pop-Location
}

# 2. Bundle SHA-256 if provided
if (-not [string]::IsNullOrWhiteSpace($BundlePath)) {
    $shaFile = "$BundlePath.sha256"
    if ((Test-Path $BundlePath) -and (Test-Path $shaFile)) {
        $exp = ((Get-Content $shaFile -Raw).Trim() -split '\s+')[0].ToUpperInvariant()
        $act = (Get-FileHash -Path $BundlePath -Algorithm SHA256).Hash.ToUpperInvariant()
        Add-Check 'BundleSha256' ($exp -eq $act) $act
    } else {
        Add-Check 'BundleSha256' $false 'Bundle or .sha256 sidecar missing'
    }
}

# 3. Tools
foreach ($t in @(
    @{ Name = 'Node'; Cmd = { (node -v 2>$null | Out-String).Trim() } },
    @{ Name = 'Npm'; Cmd = { (npm -v 2>$null | Out-String).Trim() } },
    @{ Name = 'Bun'; Cmd = { (bun -v 2>$null | Out-String).Trim() } },
    @{ Name = 'Dotnet'; Cmd = { (dotnet --version 2>$null | Out-String).Trim() } },
    @{ Name = 'Git'; Cmd = { (git --version 2>$null | Out-String).Trim() } }
)) {
    $ver = & $t.Cmd
    Add-Check "Tool_$($t.Name)" (-not [string]::IsNullOrWhiteSpace($ver)) $ver
}

# 4. Dependencies
$feDeps = Test-Path (Join-Path $WorkspaceRoot 'Fontend\node_modules')
$beAssets = Test-Path (Join-Path $WorkspaceRoot 'Backend\src\Api\obj\project.assets.json')
Add-Check 'FrontendDependencies' $feDeps 'Fontend/node_modules'
Add-Check 'BackendDependencies' $beAssets 'Backend/src/Api/obj/project.assets.json'

# 5. Environment & User Secrets (key presence only, never values)
$envLocal = Test-Path (Join-Path $WorkspaceRoot 'Fontend\.env.local')
$appDev = Test-Path (Join-Path $WorkspaceRoot 'Backend\src\Api\appsettings.json')
$appTest = Test-Path (Join-Path $WorkspaceRoot 'Backend\src\Api\appsettings.Testing.json')
Add-Check 'EnvAndAppSettings' ($envLocal -and $appDev -and $appTest) "env.local=$envLocal, appsettings=$appDev, testing=$appTest"

$secIds = @()
Get-ChildItem -Path (Join-Path $WorkspaceRoot 'Backend') -Filter '*.csproj' -Recurse -File | ForEach-Object {
    $m = Select-String -Path $_.FullName -Pattern '<UserSecretsId>([^<]+)</UserSecretsId>' -ErrorAction SilentlyContinue
    if ($m) { $secIds += $m.Matches[0].Groups[1].Value.Trim() }
}
$secFound = $true
$secSummary = @()
foreach ($id in ($secIds | Select-Object -Unique)) {
    $secFile = Join-Path $env:APPDATA "Microsoft\UserSecrets\$id\secrets.json"
    if (Test-Path $secFile) {
        $obj = Get-Content $secFile -Raw | ConvertFrom-Json
        $keyCount = @($obj.PSObject.Properties.Name).Count
        $secSummary += "${id}:present($keyCount keys)"
    } else {
        $secFound = $false
        $secSummary += "${id}:missing"
    }
}
Add-Check 'UserSecretsPresence' $secFound ($secSummary -join '; ')

# 6. Upload & learning asset count / checksum verification
$uploadsDir = Join-Path $WorkspaceRoot 'Backend\src\Api\wwwroot\uploads'
$uploadFiles = if (Test-Path $uploadsDir) { @(Get-ChildItem -Path $uploadsDir -Recurse -File) } else { @() }
Add-Check 'UploadsDirectory' ($uploadFiles.Count -gt 0) "files=$($uploadFiles.Count)"

if ([string]::IsNullOrWhiteSpace($ManifestPath)) {
    $defaultMan = Join-Path $WorkspaceRoot '.tmp\migration\last-import-manifest.json'
    if (Test-Path $defaultMan) { $ManifestPath = $defaultMan }
}
if (-not [string]::IsNullOrWhiteSpace($ManifestPath) -and (Test-Path $ManifestPath)) {
    $man = Get-Content $ManifestPath -Raw | ConvertFrom-Json
    $mismatch = 0
    $checked = 0
    foreach ($f in $man.files) {
        $target = if ($f.restoreType -eq 'usersecrets') {
            Join-Path $env:APPDATA ("Microsoft\UserSecrets\" + ($f.restorePath -replace '/', '\'))
        } else {
            Join-Path $WorkspaceRoot ($f.restorePath -replace '/', '\')
        }
        if (-not (Test-Path $target -PathType Leaf)) { $mismatch++; continue }
        $h = (Get-FileHash -Path $target -Algorithm SHA256).Hash.ToUpperInvariant()
        if ($h -ne $f.sha256.ToUpperInvariant()) { $mismatch++ }
        $checked++
    }
    Add-Check 'ManifestChecksums' ($mismatch -eq 0 -and $checked -eq $man.fileCount) "verified=$checked/$($man.fileCount), mismatches=$mismatch"
}

# 7. FE & BE builds (no full regression / Playwright)
if (-not $SkipBuilds) {
    Push-Location (Join-Path $WorkspaceRoot 'Fontend')
    try {
        bun run build | Out-Null
        Add-Check 'FrontendBuild' ($LASTEXITCODE -eq 0) 'bun run build'
    } finally {
        Pop-Location
    }

    dotnet build (Join-Path $WorkspaceRoot 'Backend\ZhongWenHub.sln') --no-restore | Out-Null
    Add-Check 'BackendBuild' ($LASTEXITCODE -eq 0) 'dotnet build --no-restore'
}

$checks | Format-Table -AutoSize
$failed = @($checks | Where-Object { $_.Status -eq 'FAIL' })
if ($failed.Count -gt 0) {
    throw "Workspace verification failed ($($failed.Count) check(s))."
}
Write-Host 'VERIFY_WORKSPACE: ALL CHECKS PASSED.' -ForegroundColor Green
