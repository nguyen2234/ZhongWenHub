[CmdletBinding()]
param(
    [ValidateSet('Start','Resume','DryRun')][string]$Action = 'DryRun',
    [string]$RepoPath = (Get-Location).Path,
    [switch]$AllowExecution
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $RepoPath).Path
$plan = Join-Path $root 'MASTER-PLAN.md'
$progress = Join-Path $root 'PROGRESS.md'
$readiness = Join-Path $root 'scripts\agents\Test-CodexReadiness.ps1'
if (-not (Test-Path $plan) -or -not (Test-Path $progress)) { throw 'RUNNER_INPUT_ERROR: MASTER-PLAN.md and PROGRESS.md are required.' }
if ($Action -ne 'DryRun' -and -not $AllowExecution) { throw 'START_CONFIRMATION_REQUIRED: pass -AllowExecution after explicit user confirmation.' }
$ready = & powershell -NoProfile -ExecutionPolicy Bypass -File $readiness -RepoPath $root | ConvertFrom-Json
if (-not $ready.codex_cli -or $ready.codex_auth -ne 'Logged in') { throw 'RUNNER_BLOCKED: Codex CLI authentication is not ready.' }
if ($Action -eq 'DryRun') {
    [ordered]@{ action = $Action; executable = 'codex exec'; model = $ready.model; plan = $plan; progress = $progress; status = 'READY_DRY_RUN'; next = 'Use -Action Start -AllowExecution only after explicit START confirmation.' } | ConvertTo-Json
    exit 0
}
throw 'RUNNER_NOT_STARTED: task selection and phase execution require explicit implementation wiring after START confirmation.'
