<#
.SYNOPSIS
  Read-only readiness report for the ZhongWenHub Lightweight Antigravity + Codex CLI workflow.
  Verifies Codex CLI, active provider/model (gpt-6.1-sol) in ~/.codex/config.toml, and configuration.
#>
[CmdletBinding()]
param([string]$RepoPath = (Get-Location).Path)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $scriptRoot 'agent-guard.ps1')

$config = Get-AgentConfig
$gitState = Get-GitState -RepoPath $RepoPath

$codexAvailable = $false
$resolvedCodex = $null
try {
    $resolvedCodex = Resolve-CodexExecutable
    $codexAvailable = ($null -ne $resolvedCodex)
} catch { $codexAvailable = $false }

$codexConfigPath = Join-Path $env:USERPROFILE ".codex\config.toml"
$configuredModel = ""
$configuredProvider = ""
$requiresOpenAiAuth = $true
if (Test-Path $codexConfigPath) {
    $tomlLines = Get-Content $codexConfigPath -Encoding UTF8
    foreach ($line in $tomlLines) {
        if ($line -match '^\s*model\s*=\s*"([^"]+)"') { $configuredModel = $Matches[1] }
        elseif ($line -match '^\s*model_provider\s*=\s*"([^"]+)"') { $configuredProvider = $Matches[1] }
        elseif ($line -match '^\s*requires_openai_auth\s*=\s*false\b') { $requiresOpenAiAuth = $false }
    }
}

$providerStatus = if (-not [string]::IsNullOrWhiteSpace($configuredProvider) -and -not $requiresOpenAiAuth) {
    "API provider '$configuredProvider' configured (requires_openai_auth=false)"
} elseif ($codexAvailable) {
    $prevEap = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try {
        ((& $resolvedCodex.ExePath $resolvedCodex.PrefixArgs "login" "status" 2>&1) -join " ").Trim()
    } catch {
        "error checking login: " + $_.Exception.Message
    } finally {
        $ErrorActionPreference = $prevEap
    }
} else { "unknown" }

$blockers = New-Object System.Collections.Generic.List[string]
if (-not $codexAvailable) { $blockers.Add('Codex CLI executable could not be resolved.') }
if ($configuredModel -ne $config.reviewer.model) { $blockers.Add("Codex config model '$configuredModel' != expected '$($config.reviewer.model)'.") }
if (-not [bool]$config.policies.automatedCodexEnabled) { $blockers.Add('automatedCodexEnabled is set to false in agent-config.json.') }

$isReady = ($blockers.Count -eq 0)
$status = if ($isReady) { 'READY' } else { 'BLOCKED' }

$report = [ordered]@{
    project                      = 'ZhongWenHub'
    workflow_model               = 'lightweight-dual-agent'
    repo_branch                  = $gitState.Branch
    repo_head_sha                = $gitState.HeadSha
    worktree_dirty               = $gitState.IsDirty
    codex_cli_detected           = $codexAvailable
    codex_model                  = $configuredModel
    codex_provider_status        = $providerStatus
    automated_codex_enabled      = [bool]$config.policies.automatedCodexEnabled
    one_prompt_automation_status = $status
    blockers                     = @($blockers.ToArray())
    next_action                  = if ($isReady) { 'Ready for Antigravity execution loop + automated Codex CLI (PLAN / DEBUG / REVIEW).' } else { 'Resolve listed blockers before starting automated workflow.' }
}
$report | ConvertTo-Json -Depth 5
