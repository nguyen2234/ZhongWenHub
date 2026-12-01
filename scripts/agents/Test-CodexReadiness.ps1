<#[
.SYNOPSIS
  Read-only readiness check for the Codex-first workflow.
#>
[CmdletBinding()]
param([string]$RepoPath = (Get-Location).Path)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $scriptRoot 'agent-guard.ps1')

$config = Get-AgentConfig
$gitState = Get-GitState -RepoPath $RepoPath
$codex = $null
$login = 'unknown'
try {
    $codex = Resolve-CodexExecutable
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $loginOut = (& $codex.ExePath $codex.PrefixArgs 'login' 'status' 2>&1) -join ' '
        if ($loginOut -match '(?i)Logged in') { $login = 'Logged in' } else { $login = $loginOut.Trim() }
    } finally { $ErrorActionPreference = $prevEap }
} catch { $login = 'Unavailable' }

$keyName = if ($config.provider.apiKeyEnv) { [string]$config.provider.apiKeyEnv } else { '' }
$keyPresent = -not [string]::IsNullOrWhiteSpace($keyName) -and
    -not [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($keyName))
$mcpNames = @()
if ($codex) {
    try {
        $mcpRaw = (& $codex.ExePath $codex.PrefixArgs 'mcp' 'list' '--json' 2>$null) -join "`n"
        $mcpData = $mcpRaw | ConvertFrom-Json
        if ($mcpData -is [array]) { $mcpNames = @($mcpData | ForEach-Object { $_.name }) }
        elseif ($mcpData.servers) { $mcpNames = @($mcpData.servers | ForEach-Object { $_.name }) }
    } catch { $mcpNames = @() }
}
$report = [ordered]@{
    workflow = $config.workflowModel
    model = $config.reviewer.model
    provider = if ($config.provider.name) { $config.provider.name } else { 'Global Codex configuration' }
    codex_cli = [bool]$codex
    codex_auth = $login
    provider_key_present = $keyPresent
    mcp_servers = $mcpNames
    repo_branch = $gitState.Branch
    repo_head_sha = $gitState.HeadSha
    worktree_dirty = $gitState.IsDirty
    reasoning = $config.reviewer.reasoning
}
$report | ConvertTo-Json -Depth 5
