<#
.SYNOPSIS
    Exports all non-Git local ZhongWenHub environment state into a single encrypted handover bundle.
.DESCRIPTION
    Detects and packages .env files, ASP.NET Core User Secrets, local appsettings overrides,
    uploads/learning materials, gitignored UI assets, agent checkpoints, and environment metadata
    into one AES-256-CBC + HMAC-SHA256 encrypted bundle (.zwhpkg) with a SHA-256 sidecar.
    Never logs or stores the passphrase and never touches SQL Server data or Windows personal credentials.
#>
[CmdletBinding()]
param(
    [string]$WorkspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
    [string]$OutputDir = 'D:\ZhongWenHub_Handover',
    [string]$LanTargetPath = '',
    [Security.SecureString]$Passphrase,
    [switch]$IncludeResources
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

function ConvertFrom-SecureStringPlain([Security.SecureString]$Secure) {
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Protect-FileAesHmac {
    param(
        [string]$InputZipPath,
        [string]$OutputPkgPath,
        [string]$PasswordText
    )
    $salt = New-Object byte[] 16
    $iv = New-Object byte[] 16
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($salt)
    $rng.GetBytes($iv)
    $rng.Dispose()

    $kdf = New-Object System.Security.Cryptography.Rfc2898DeriveBytes($PasswordText, $salt, 100000, [System.Security.Cryptography.HashAlgorithmName]::SHA256)
    $keyMaterial = $kdf.GetBytes(64)
    $kdf.Dispose()

    $encKey = $keyMaterial[0..31]
    $macKey = $keyMaterial[32..63]

    $tmpCipher = "$OutputPkgPath.tmpcipher"
    $aes = [System.Security.Cryptography.Aes]::Create()
    $aes.KeySize = 256
    $aes.Mode = [System.Security.Cryptography.CipherMode]::CBC
    $aes.Padding = [System.Security.Cryptography.PaddingMode]::PKCS7
    $aes.Key = $encKey
    $aes.IV = $iv

    try {
        $fsIn = [IO.File]::OpenRead($InputZipPath)
        $fsCipher = [IO.File]::Create($tmpCipher)
        try {
            $cs = New-Object System.Security.Cryptography.CryptoStream($fsCipher, $aes.CreateEncryptor(), [System.Security.Cryptography.CryptoStreamMode]::Write)
            $fsIn.CopyTo($cs)
            $cs.FlushFinalBlock()
            $cs.Dispose()
        } finally {
            $fsIn.Dispose()
            $fsCipher.Dispose()
        }

        $header = [Text.Encoding]::ASCII.GetBytes('ZWHPKG1') + $salt + $iv
        $hmac = New-Object System.Security.Cryptography.HMACSHA256(,$macKey)
        try {
            $hmac.TransformBlock($header, 0, $header.Length, $header, 0) | Out-Null
            $fsReadCipher = [IO.File]::OpenRead($tmpCipher)
            $buf = New-Object byte[] 65536
            while (($read = $fsReadCipher.Read($buf, 0, $buf.Length)) -gt 0) {
                $hmac.TransformBlock($buf, 0, $read, $buf, 0) | Out-Null
            }
            $fsReadCipher.Dispose()
            $hmac.TransformFinalBlock([byte[]]@(), 0, 0) | Out-Null
            $tag = $hmac.Hash

            $fsOut = [IO.File]::Create($OutputPkgPath)
            try {
                $fsOut.Write($header, 0, $header.Length)
                $fsOut.Write($tag, 0, $tag.Length)
                $fsReadCipher2 = [IO.File]::OpenRead($tmpCipher)
                try { $fsReadCipher2.CopyTo($fsOut) } finally { $fsReadCipher2.Dispose() }
            } finally {
                $fsOut.Dispose()
            }
        } finally {
            $hmac.Dispose()
        }
    } finally {
        $aes.Dispose()
        [Array]::Clear($encKey, 0, $encKey.Length)
        [Array]::Clear($macKey, 0, $macKey.Length)
        if (Test-Path $tmpCipher) { Remove-Item $tmpCipher -Force }
    }
}

if (-not $Passphrase) {
    $Passphrase = Read-Host -AsSecureString 'Enter encryption passphrase for ZhongWenHub handover bundle'
    $confirm = Read-Host -AsSecureString 'Confirm encryption passphrase'
    $p1 = ConvertFrom-SecureStringPlain $Passphrase
    $p2 = ConvertFrom-SecureStringPlain $confirm
    if ([string]::IsNullOrWhiteSpace($p1) -or $p1 -ne $p2) {
        throw 'Passphrase mismatch or empty.'
    }
    $plainPass = $p1
} else {
    $plainPass = ConvertFrom-SecureStringPlain $Passphrase
    if ([string]::IsNullOrWhiteSpace($plainPass)) {
        throw 'Passphrase cannot be empty.'
    }
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$staging = Join-Path $env:TEMP "zwh_export_$timestamp"
$payloadDir = Join-Path $staging 'payload'
New-Item -ItemType Directory -Force -Path $payloadDir | Out-Null

$fileManifest = New-Object System.Collections.Generic.List[object]

function Add-StagingFile {
    param(
        [string]$SourcePath,
        [string]$BundleRelPath,
        [string]$RestoreTargetType,
        [string]$RestoreRelPath
    )
    if (-not (Test-Path $SourcePath -PathType Leaf)) { return }
    $dest = Join-Path $payloadDir $BundleRelPath
    New-Item -ItemType Directory -Force -Path (Split-Path $dest -Parent) | Out-Null
    Copy-Item -Path $SourcePath -Destination $dest -Force
    $hash = (Get-FileHash -Path $SourcePath -Algorithm SHA256).Hash
    $len = (Get-Item $SourcePath).Length
    $fileManifest.Add([pscustomobject]@{
        bundlePath = $BundleRelPath.Replace('\', '/')
        restoreType = $RestoreTargetType
        restorePath = $RestoreRelPath.Replace('\', '/')
        sizeBytes = $len
        sha256 = $hash
    })
}

Push-Location $WorkspaceRoot
try {
    $gitBranch = (git rev-parse --abbrev-ref HEAD).Trim()
    $gitHead = (git rev-parse HEAD).Trim()
    $gitRemote = (git remote get-url origin).Trim()
    $gitDirty = @(git status --porcelain --untracked-files=no).Count -gt 0

    # 1. Local .env files (excluding .env.example)
    Get-ChildItem -Path $WorkspaceRoot -Filter '.env*' -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notmatch '\\node_modules\\|\\bin\\|\\obj\\|\\\.git\\' -and $_.Name -ne '.env.example' } |
        ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
        }

    # 2. Local appsettings overrides (gitignored or untracked)
    Get-ChildItem -Path (Join-Path $WorkspaceRoot 'Backend\src\Api') -Filter 'appsettings*.Local.json' -File -ErrorAction SilentlyContinue |
        ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
        }

    # 3. ASP.NET Core User Secrets (detected dynamically from csproj)
    $userSecretIds = @()
    Get-ChildItem -Path (Join-Path $WorkspaceRoot 'Backend') -Filter '*.csproj' -Recurse -File | ForEach-Object {
        $m = Select-String -Path $_.FullName -Pattern '<UserSecretsId>([^<]+)</UserSecretsId>' -ErrorAction SilentlyContinue
        if ($m) {
            $id = $m.Matches[0].Groups[1].Value.Trim()
            if ($userSecretIds -notcontains $id) { $userSecretIds += $id }
        }
    }
    $userSecretKeys = @()
    foreach ($secId in $userSecretIds) {
        $secFile = Join-Path $env:APPDATA "Microsoft\UserSecrets\$secId\secrets.json"
        if (Test-Path $secFile) {
            Add-StagingFile -SourcePath $secFile -BundleRelPath "usersecrets\$secId\secrets.json" -RestoreTargetType 'usersecrets' -RestoreRelPath "$secId\secrets.json"
            try {
                $secObj = Get-Content $secFile -Raw | ConvertFrom-Json
                $userSecretKeys += ($secObj.PSObject.Properties.Name | ForEach-Object { "$secId`:$_" })
            } catch { }
        }
    }

    # 4. Uploads (avatars, transcripts, videos, learning materials)
    $uploadsRoot = Join-Path $WorkspaceRoot 'Backend\src\Api\wwwroot\uploads'
    if (Test-Path $uploadsRoot) {
        Get-ChildItem -Path $uploadsRoot -Recurse -File | ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
        }
    }

    # 5. Gitignored dashboard assets & HSK patch files
    $dashImages = Join-Path $WorkspaceRoot 'Fontend\public\images\dashboard'
    if (Test-Path $dashImages) {
        Get-ChildItem -Path $dashImages -File | ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            $tracked = git ls-files -- $rel
            if ([string]::IsNullOrWhiteSpace(($tracked | Out-String))) {
                Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
            }
        }
    }
    $patchesDir = Join-Path $WorkspaceRoot 'data\hsk20\patches'
    if (Test-Path $patchesDir) {
        Get-ChildItem -Path $patchesDir -File | ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
        }
    }

    if ($IncludeResources -and (Test-Path (Join-Path $WorkspaceRoot 'resources'))) {
        Get-ChildItem -Path (Join-Path $WorkspaceRoot 'resources') -Recurse -File | ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
        }
    }

    # 6. Local agent config & checkpoints (only project-scoped)
    foreach ($extraRel in @('.serena\project.local.yml', '.vscode\settings.json')) {
        $p = Join-Path $WorkspaceRoot $extraRel
        if (Test-Path $p -PathType Leaf) {
            Add-StagingFile -SourcePath $p -BundleRelPath (Join-Path 'workspace' $extraRel) -RestoreTargetType 'workspace' -RestoreRelPath $extraRel
        }
    }
    $accTmp = Join-Path $WorkspaceRoot '.tmp\acceptance'
    if (Test-Path $accTmp) {
        Get-ChildItem -Path $accTmp -Recurse -File -Include '*.json','*.md' | ForEach-Object {
            $rel = $_.FullName.Substring($WorkspaceRoot.Length).TrimStart('\')
            Add-StagingFile -SourcePath $_.FullName -BundleRelPath (Join-Path 'workspace' $rel) -RestoreTargetType 'workspace' -RestoreRelPath $rel
        }
    }

    # 7. Tool versions & DPAPI detection
    $dpDir = Join-Path $env:LOCALAPPDATA 'ASP.NET\DataProtection-Keys'
    $dpCount = if (Test-Path $dpDir) { @(Get-ChildItem $dpDir -Filter 'key-*.xml').Count } else { 0 }

    $tools = [pscustomobject]@{
        node = (node -v 2>$null | Out-String).Trim()
        npm = (npm -v 2>$null | Out-String).Trim()
        bun = (bun -v 2>$null | Out-String).Trim()
        dotnet = (dotnet --version 2>$null | Out-String).Trim()
        git = (git --version 2>$null | Out-String).Trim()
    }

    $manifest = [pscustomobject]@{
        schemaVersion = 1
        exportedAt = (Get-Date).ToString('o')
        sourceWorkspaceRoot = $WorkspaceRoot
        git = [pscustomobject]@{
            repository = $gitRemote
            branch = $gitBranch
            headCommit = $gitHead
            hasTrackedDirtyChanges = $gitDirty
        }
        tools = $tools
        sqlServer = [pscustomobject]@{
            instance = '.\SQLEXPRESS'
            primaryDatabases = @('ZhongWenHub_Dev', 'ZhongWenHub_Test')
            note = 'SQL Server databases are transferred manually by the project owner; never auto-migrate or auto-seed on startup.'
        }
        dpapiDetected = ($dpCount -gt 0)
        requiresReauthentication = @(
            'Admin AI Provider API keys stored encrypted in SQL Server ai_provider_configs (Windows DPAPI DataProtection key-bound)',
            'GitHub / gh CLI / IDE / Codex CLI authentication sessions'
        )
        userSecretIds = $userSecretIds
        userSecretKeys = $userSecretKeys
        fileCount = $fileManifest.Count
        files = $fileManifest
    }

    $manifestPath = Join-Path $staging 'manifest.json'
    $manifest | ConvertTo-Json -Depth 6 | Set-Content -Path $manifestPath -Encoding UTF8

    $zipPath = Join-Path $env:TEMP "zwh_bundle_$timestamp.zip"
    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    [System.IO.Compression.ZipFile]::CreateFromDirectory($staging, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)

    $pkgName = "ZhongWenHub_Handover_$timestamp.zwhpkg"
    $pkgPath = Join-Path $OutputDir $pkgName
    Protect-FileAesHmac -InputZipPath $zipPath -OutputPkgPath $pkgPath -PasswordText $plainPass

    $pkgHash = (Get-FileHash -Path $pkgPath -Algorithm SHA256).Hash
    "$pkgHash  $pkgName" | Set-Content -Path "$pkgPath.sha256" -Encoding ASCII

    if (-not [string]::IsNullOrWhiteSpace($LanTargetPath) -and (Test-Path $LanTargetPath)) {
        Copy-Item -Path $pkgPath -Destination (Join-Path $LanTargetPath $pkgName) -Force
        Copy-Item -Path "$pkgPath.sha256" -Destination (Join-Path $LanTargetPath "$pkgName.sha256") -Force
        Write-Host "LAN transfer completed to: $LanTargetPath"
    }

    [pscustomobject]@{
        bundlePath = $pkgPath
        sha256Path = "$pkgPath.sha256"
        sha256 = $pkgHash
        sizeBytes = (Get-Item $pkgPath).Length
        sizeMB = [math]::Round((Get-Item $pkgPath).Length / 1MB, 2)
        fileCount = $fileManifest.Count
        gitBranch = $gitBranch
        gitHead = $gitHead
        tools = $tools
        dpapiDetected = ($dpCount -gt 0)
    } | ConvertTo-Json -Depth 4
} finally {
    Pop-Location
    if (Test-Path $staging) { Remove-Item -Path $staging -Recurse -Force -ErrorAction SilentlyContinue }
    if ($zipPath -and (Test-Path $zipPath)) { Remove-Item -Path $zipPath -Force -ErrorAction SilentlyContinue }
    $plainPass = $null
}
