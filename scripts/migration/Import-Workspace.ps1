<#
.SYNOPSIS
    Restores ZhongWenHub workspace, tools, dependencies, and encrypted handover bundle on a new machine.
.DESCRIPTION
    Safely clones/updates the Git repository on feature/course-unification, installs missing tools
    (Git, Node.js, Bun, .NET SDK, Playwright Chromium), restores FE/BE dependencies from lockfiles,
    verifies and decrypts the .zwhpkg bundle, preserves existing files before overwriting,
    adjusts absolute workspace paths, checks ports/SQL connectivity read-only, and reports DPAPI items.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$BundlePath,
    [string]$TargetRoot = 'D:\ZhongWenHub',
    [string]$RepoUrl = 'https://github.com/nguyen2234/ZhongWenHub.git',
    [string]$Branch = 'feature/course-unification',
    [Security.SecureString]$Passphrase,
    [switch]$SkipToolInstall,
    [switch]$SkipBuildCheck
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

function ConvertFrom-SecureStringPlain([Security.SecureString]$Secure) {
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Unprotect-FileAesHmac {
    param(
        [string]$PkgPath,
        [string]$OutputZipPath,
        [string]$PasswordText
    )
    $fs = [IO.File]::OpenRead($PkgPath)
    try {
        $magic = New-Object byte[] 7
        if ($fs.Read($magic, 0, 7) -ne 7 -or [Text.Encoding]::ASCII.GetString($magic) -ne 'ZWHPKG1') {
            throw 'Invalid bundle header.'
        }
        $salt = New-Object byte[] 16
        $iv = New-Object byte[] 16
        $tag = New-Object byte[] 32
        if ($fs.Read($salt, 0, 16) -ne 16 -or $fs.Read($iv, 0, 16) -ne 16 -or $fs.Read($tag, 0, 32) -ne 32) {
            throw 'Corrupted bundle metadata.'
        }

        $kdf = New-Object System.Security.Cryptography.Rfc2898DeriveBytes($PasswordText, $salt, 100000, [System.Security.Cryptography.HashAlgorithmName]::SHA256)
        $keyMaterial = $kdf.GetBytes(64)
        $kdf.Dispose()
        $encKey = $keyMaterial[0..31]
        $macKey = $keyMaterial[32..63]

        $header = [Text.Encoding]::ASCII.GetBytes('ZWHPKG1') + $salt + $iv
        $hmac = New-Object System.Security.Cryptography.HMACSHA256(,$macKey)
        try {
            $hmac.TransformBlock($header, 0, $header.Length, $header, 0) | Out-Null
            $cipherStart = $fs.Position
            $buf = New-Object byte[] 65536
            while (($read = $fs.Read($buf, 0, $buf.Length)) -gt 0) {
                $hmac.TransformBlock($buf, 0, $read, $buf, 0) | Out-Null
            }
            $hmac.TransformFinalBlock([byte[]]@(), 0, 0) | Out-Null
            $computed = $hmac.Hash
            $diff = 0
            for ($i = 0; $i -lt 32; $i++) { $diff = $diff -bor ($computed[$i] -bxor $tag[$i]) }
            if ($diff -ne 0) {
                throw 'Bundle integrity/passphrase verification failed (HMAC mismatch).'
            }

            $fs.Position = $cipherStart
            $aes = [System.Security.Cryptography.Aes]::Create()
            $aes.KeySize = 256
            $aes.Mode = [System.Security.Cryptography.CipherMode]::CBC
            $aes.Padding = [System.Security.Cryptography.PaddingMode]::PKCS7
            $aes.Key = $encKey
            $aes.IV = $iv
            try {
                $fsOut = [IO.File]::Create($OutputZipPath)
                try {
                    $cs = New-Object System.Security.Cryptography.CryptoStream($fs, $aes.CreateDecryptor(), [System.Security.Cryptography.CryptoStreamMode]::Read)
                    try { $cs.CopyTo($fsOut) } finally { $cs.Dispose() }
                } finally {
                    $fsOut.Dispose()
                }
            } finally {
                $aes.Dispose()
            }
        } finally {
            $hmac.Dispose()
            [Array]::Clear($encKey, 0, $encKey.Length)
            [Array]::Clear($macKey, 0, $macKey.Length)
        }
    } finally {
        $fs.Dispose()
    }
}

function Ensure-Tool {
    param(
        [string]$Cmd,
        [string]$WingetId,
        [string]$DisplayName
    )
    if (Get-Command $Cmd -ErrorAction SilentlyContinue) {
        Write-Host "[OK] $DisplayName already installed."
        return
    }
    if ($SkipToolInstall) {
        Write-Warning "$DisplayName is missing and -SkipToolInstall was specified."
        return
    }
    if ($Cmd -eq 'bun') {
        Write-Host "[INSTALL] Installing Bun..."
        Invoke-Expression (Invoke-RestMethod -Uri 'https://bun.sh/install.ps1')
        $env:PATH = "$env:USERPROFILE\.bun\bin;$env:PATH"
        return
    }
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host "[INSTALL] Installing $DisplayName via winget ($WingetId)..."
        winget install --id $WingetId --exact --accept-source-agreements --accept-package-agreements
    } else {
        Write-Warning "winget unavailable; please install $DisplayName manually."
    }
}

if (-not (Test-Path $BundlePath -PathType Leaf)) {
    throw "Bundle not found: $BundlePath"
}

$shaSidecar = "$BundlePath.sha256"
if (Test-Path $shaSidecar) {
    $expectedHash = ((Get-Content $shaSidecar -Raw).Trim() -split '\s+')[0].ToUpperInvariant()
    $actualHash = (Get-FileHash -Path $BundlePath -Algorithm SHA256).Hash.ToUpperInvariant()
    if ($expectedHash -ne $actualHash) {
        throw "Bundle SHA-256 mismatch! Expected=$expectedHash Actual=$actualHash"
    }
    Write-Host "[OK] Bundle SHA-256 verified: $actualHash"
}

if (-not $Passphrase) {
    $Passphrase = Read-Host -AsSecureString 'Enter decryption passphrase for ZhongWenHub handover bundle'
}
$plainPass = ConvertFrom-SecureStringPlain $Passphrase
if ([string]::IsNullOrWhiteSpace($plainPass)) {
    throw 'Passphrase cannot be empty.'
}

$timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$staging = Join-Path $env:TEMP "zwh_import_$timestamp"
New-Item -ItemType Directory -Force -Path $staging | Out-Null

try {
    $zipPath = Join-Path $staging 'bundle.zip'
    Unprotect-FileAesHmac -PkgPath $BundlePath -OutputZipPath $zipPath -PasswordText $plainPass
    $plainPass = $null

    $extractDir = Join-Path $staging 'extracted'
    [System.IO.Compression.ZipFile]::ExtractToDirectory($zipPath, $extractDir)

    $manifestPath = Join-Path $extractDir 'manifest.json'
    if (-not (Test-Path $manifestPath)) {
        throw 'manifest.json missing from decrypted bundle.'
    }
    $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
    Write-Host "[OK] Decrypted bundle exported at $($manifest.exportedAt) from $($manifest.git.branch)@$($manifest.git.headCommit)"

    # 1. Tools
    Ensure-Tool -Cmd 'git' -WingetId 'Git.Git' -DisplayName 'Git'
    Ensure-Tool -Cmd 'node' -WingetId 'OpenJS.NodeJS.LTS' -DisplayName 'Node.js'
    Ensure-Tool -Cmd 'bun' -WingetId '' -DisplayName 'Bun'
    Ensure-Tool -Cmd 'dotnet' -WingetId 'Microsoft.DotNet.SDK.10' -DisplayName '.NET SDK 10'

    # 2. Git repository setup (preserve existing changes safely)
    if (-not (Test-Path $TargetRoot)) {
        New-Item -ItemType Directory -Force -Path (Split-Path $TargetRoot -Parent) | Out-Null
        git clone --branch $Branch $RepoUrl $TargetRoot
    } elseif (Test-Path (Join-Path $TargetRoot '.git')) {
        Push-Location $TargetRoot
        try {
            $dirty = @(git status --porcelain --untracked-files=no)
            if ($dirty.Count -gt 0) {
                Write-Warning "Existing uncommitted tracked changes detected in $TargetRoot; creating safety stash before checkout/pull."
                git stash push -m "pre-migration-backup-$timestamp"
            }
            git fetch origin --prune
            git checkout $Branch
            git pull --ff-only origin $Branch
        } finally {
            Pop-Location
        }
    } else {
        throw "$TargetRoot exists and is not a Git repository. Aborting to avoid overwriting existing data."
    }

    # Verify expected commit presence
    Push-Location $TargetRoot
    try {
        $currentHead = (git rev-parse HEAD).Trim()
        Write-Host "[OK] Repository at $Branch ($currentHead)"
    } finally {
        Pop-Location
    }

    # 3. Restore dependencies from lockfiles
    Push-Location (Join-Path $TargetRoot 'Fontend')
    try {
        Write-Host '[RESTORE] Installing Frontend dependencies from bun.lock...'
        bun install --frozen-lockfile
        if (-not $SkipToolInstall) {
            Write-Host '[RESTORE] Ensuring Playwright Chromium browser...'
            bunx playwright install chromium
        }
    } finally {
        Pop-Location
    }

    Write-Host '[RESTORE] Restoring Backend NuGet dependencies...'
    dotnet restore (Join-Path $TargetRoot 'Backend\ZhongWenHub.sln')

    # 4. Restore encrypted payload files with pre-overwrite backup and SHA-256 verification
    $backupRoot = Join-Path $TargetRoot ".migration-backup\$timestamp"
    $payloadDir = Join-Path $extractDir 'payload'
    $oldRoot = [string]$manifest.sourceWorkspaceRoot

    foreach ($entry in $manifest.files) {
        $srcFile = Join-Path $payloadDir ($entry.bundlePath -replace '/', '\')
        if (-not (Test-Path $srcFile -PathType Leaf)) {
            throw "Missing file in bundle payload: $($entry.bundlePath)"
        }
        $actualFileHash = (Get-FileHash -Path $srcFile -Algorithm SHA256).Hash.ToUpperInvariant()
        if ($actualFileHash -ne $entry.sha256.ToUpperInvariant()) {
            throw "Payload file checksum mismatch: $($entry.bundlePath)"
        }

        if ($entry.restoreType -eq 'usersecrets') {
            $destFile = Join-Path $env:APPDATA ("Microsoft\UserSecrets\" + ($entry.restorePath -replace '/', '\'))
        } else {
            $destFile = Join-Path $TargetRoot ($entry.restorePath -replace '/', '\')
        }

        if (Test-Path $destFile -PathType Leaf) {
            $existingHash = (Get-FileHash -Path $destFile -Algorithm SHA256).Hash.ToUpperInvariant()
            if ($existingHash -ne $actualFileHash) {
                $bakDest = Join-Path $backupRoot ($entry.restorePath -replace '/', '\')
                New-Item -ItemType Directory -Force -Path (Split-Path $bakDest -Parent) | Out-Null
                Copy-Item -Path $destFile -Destination $bakDest -Force
            }
        }

        New-Item -ItemType Directory -Force -Path (Split-Path $destFile -Parent) | Out-Null
        Copy-Item -Path $srcFile -Destination $destFile -Force

        # Adjust absolute workspace paths if migrating to a different drive/folder
        if ($oldRoot -and $oldRoot -ne $TargetRoot -and $entry.restorePath -in @('.serena/project.local.yml', '.vscode/settings.json')) {
            $txt = Get-Content $destFile -Raw
            $txt = $txt.Replace($oldRoot, $TargetRoot).Replace($oldRoot.Replace('\', '/'), $TargetRoot.Replace('\', '/'))
            Set-Content -Path $destFile -Value $txt -Encoding UTF8
        }
    }

    # Save sanitized manifest copy (no secrets) for Verify-Workspace.ps1
    $metaOutDir = Join-Path $TargetRoot '.tmp\migration'
    New-Item -ItemType Directory -Force -Path $metaOutDir | Out-Null
    Copy-Item -Path $manifestPath -Destination (Join-Path $metaOutDir 'last-import-manifest.json') -Force

    # 5. Check ports and SQL Server connectivity read-only (no migration/seed/start)
    foreach ($port in @(5000, 5173)) {
        $inUse = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        if ($inUse) { Write-Warning "Port $port is already in use on this machine." }
        else { Write-Host "[OK] Port $port is available." }
    }
    if (Get-Command sqlcmd -ErrorAction SilentlyContinue) {
        sqlcmd -S '.\SQLEXPRESS' -E -C -Q 'SELECT @@SERVERNAME AS Instance, DB_ID(''ZhongWenHub_Dev'') AS DevId, DB_ID(''ZhongWenHub_Test'') AS TestId;' 2>$null
    } else {
        Write-Warning 'sqlcmd not found; verify SQL Server .\SQLEXPRESS and manual DB restore before starting Backend.'
    }

    if (-not $SkipBuildCheck) {
        & (Join-Path $PSScriptRoot 'Verify-Workspace.ps1') -WorkspaceRoot $TargetRoot -ManifestPath (Join-Path $metaOutDir 'last-import-manifest.json')
    }

    Write-Host ''
    Write-Host '=== IMPORTANT RE-AUTHENTICATION REQUIRED (DPAPI / MACHINE-BOUND) ===' -ForegroundColor Yellow
    foreach ($item in $manifest.requiresReauthentication) {
        Write-Host " - $item" -ForegroundColor Yellow
    }
    Write-Host 'Import completed safely. Restore SQL Server databases manually before launching Backend.' -ForegroundColor Green
} finally {
    $plainPass = $null
    if (Test-Path $staging) { Remove-Item -Path $staging -Recurse -Force -ErrorAction SilentlyContinue }
}
