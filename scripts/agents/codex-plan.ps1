<#
.SYNOPSIS
  Lightweight Non-interactive Codex Planner & Debugger for ZhongWenHub.
  Runs in read-only sandbox directly against the ZhongWenHub repository using
  the configured API provider in ~/.codex/config.toml (model: gpt-6.1-sol).
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$TaskPrompt,
    [ValidateSet("plan", "debug")]
    [string]$Mode = "plan",
    [ValidateSet("", "low", "medium", "high", "xhigh")]
    [string]$ReasoningEffort = "",
    [string[]]$ScopeFiles = @(),
    [string]$ErrorContext = "",
    [string]$RepoPath = (Get-Location).Path,
    [string]$OutFile = "",
    [switch]$AllowLocalUserBoundary
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "agent-guard.ps1")

$config = Get-AgentConfig
if ($AllowLocalUserBoundary) { Assert-LocalFixtureOptIn -RepoPath $RepoPath }
Assert-DatabaseSafety | Out-Null

$gitState = Get-GitState -RepoPath $RepoPath
$baseSha = Resolve-GitCommitSha -RepoPath $RepoPath -ShaOrRef $gitState.HeadSha

$effort = if (-not [string]::IsNullOrWhiteSpace($ReasoningEffort)) {
    $ReasoningEffort
} elseif ($Mode -eq "debug") {
    $config.reviewer.reasoning.debugging
} else {
    $config.reviewer.reasoning.planning
}

$rawOut = if ([string]::IsNullOrWhiteSpace($OutFile)) {
    Join-Path $env:TEMP ("zhongwenhub-$Mode-" + $PID + ".json")
} else {
    Resolve-ApprovedArtifactPath -CandidatePath $OutFile -RepoPath $RepoPath
}

$schemaPath = Join-Path $PSScriptRoot "plan-schema.json"
$scopeBlock = if ($ScopeFiles.Count -gt 0) { "`nRelevant files: " + ($ScopeFiles -join ", ") } else { "" }
$errorBlock = if (-not [string]::IsNullOrWhiteSpace($ErrorContext)) { "`n<ERROR_CONTEXT>`n$ErrorContext`n</ERROR_CONTEXT>" } else { "" }

$roleDesc = if ($Mode -eq "debug") {
    "Technical Advisor & Debugger (identify root cause, exact file/function/line, concrete fix, and regression test)"
} else {
    "Technical Advisor & Planner (propose concise, actionable implementation plan)"
}

$prompt = @"
You are Agent 2 ($roleDesc) for ZhongWenHub.
Mode: $Mode | Sandbox: read-only | Repository: $RepoPath | Base SHA: $baseSha (branch: $($gitState.Branch)).
RULES:
- Do NOT modify any source code.
- Be concise and actionable. No generic advice, no out-of-scope refactors, no full-file rewrites.
- Database rule: ZhongWenHub_Dev is Zero-Write; tests use ZhongWenHub_Test, ZhongWenHub_FreshTest, or ZhongWenHub_Clean_{GUID}.
$scopeBlock$errorBlock
<TASK_DESCRIPTION>
$TaskPrompt
</TASK_DESCRIPTION>

Return ONLY valid JSON matching the output schema with base_sha="$baseSha".
"@

$resultJson = Invoke-CodexSandboxed `
    -WorkingDir $RepoPath -PromptText $prompt -SchemaPath $schemaPath -OutputFile $rawOut `
    -Model $config.reviewer.model -ReasoningEffort $effort `
    -TimeoutSeconds ([int]$config.reviewer.timeoutSeconds)

$null = Test-PlanOutputValid -JsonText $resultJson -ExpectedBaseSha $baseSha
Write-Output $resultJson
