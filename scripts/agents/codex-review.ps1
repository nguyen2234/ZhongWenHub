<#
.SYNOPSIS
  Lightweight Non-interactive Codex Reviewer for ZhongWenHub.
  Runs in read-only sandbox directly on the ZhongWenHub repository.
  Includes staged, unstaged, and untracked files (or BaseSha..HeadSha when specified),
  with NO hard 60,000-char diff truncation and NO worktree-dirty rejection.
#>
[CmdletBinding()]
param(
    [string]$BaseSha = "",
    [string]$HeadSha = "",
    [string]$RepoPath = (Get-Location).Path,
    [ValidateSet("initial", "rereview", "security", "final")]
    [string]$ReviewMode = "initial",
    [ValidateSet("", "low", "medium", "high", "xhigh")]
    [string]$ReasoningEffort = "",
    [string[]]$ScopeFiles = @(),
    [string]$OutFile = "",
    [string]$PreviousFindingsFile = "",
    [string]$PreviousReviewedSha = "",
    [string]$RegressionSummaryFile = "",
    [switch]$AllowDirty,
    [switch]$AllowLocalUserBoundary
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "agent-guard.ps1")

$config = Get-AgentConfig
if ($AllowLocalUserBoundary) { Assert-LocalFixtureOptIn -RepoPath $RepoPath }
Assert-DatabaseSafety | Out-Null

$gitState = Get-GitState -RepoPath $RepoPath
$resolvedBase = if ([string]::IsNullOrWhiteSpace($BaseSha)) { $gitState.HeadSha } else { Resolve-GitCommitSha -RepoPath $RepoPath -ShaOrRef $BaseSha }
$resolvedHead = if ([string]::IsNullOrWhiteSpace($HeadSha)) { $gitState.HeadSha } else { Resolve-GitCommitSha -RepoPath $RepoPath -ShaOrRef $HeadSha }
Assert-AncestorSha -RepoPath $RepoPath -AncestorSha $resolvedBase -DescendantSha $resolvedHead

$rawOut = if ([string]::IsNullOrWhiteSpace($OutFile)) {
    Join-Path $env:TEMP ("zhongwenhub-review-" + $PID + ".json")
} else {
    Resolve-ApprovedArtifactPath -CandidatePath $OutFile -RepoPath $RepoPath
}

$reasoning = if (-not [string]::IsNullOrWhiteSpace($ReasoningEffort)) {
    $ReasoningEffort
} else {
    switch ($ReviewMode) {
        "rereview" { $config.reviewer.reasoning.simpleReReview }
        "security" { $config.reviewer.reasoning.complexSecurityReview }
        "final"    { $config.reviewer.reasoning.complexSecurityReview }
        default    { $config.reviewer.reasoning.initialReview }
    }
}

function Invoke-GitFiltered {
    param([string[]]$GitArgs)
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $lines = @(& git -C $RepoPath @GitArgs 2>&1)
        $code = $LASTEXITCODE
        # Filter out benign Git LF/CRLF warnings so they are never treated as execution errors
        $filtered = @($lines | Where-Object { $_ -notmatch '^warning:\s+in the working copy of .*, (LF|CRLF) will be replaced by (CRLF|LF)' })
        if ($code -ne 0) {
            throw ("GIT_ERROR (exit $code): " + ($filtered -join "`n"))
        }
        return ($filtered -join "`n")
    } finally {
        $ErrorActionPreference = $prevEap
    }
}

$diffExcludes = @('--')
if ($ScopeFiles.Count -gt 0) {
    $diffExcludes += $ScopeFiles
} else {
    $diffExcludes += @('.', ':(exclude)node_modules', ':(exclude)*/bin/*', ':(exclude)*/obj/*', ':(exclude)*/dist/*', ':(exclude)*lock*', ':(exclude)backups', ':(exclude)resources')
}

$sections = New-Object System.Collections.Generic.List[string]
if ($resolvedBase -ne $resolvedHead) {
    $commitStat = Invoke-GitFiltered -GitArgs (@('diff', '--stat', "$resolvedBase..$resolvedHead") + $diffExcludes)
    $commitPatch = Invoke-GitFiltered -GitArgs (@('diff', "$resolvedBase..$resolvedHead") + $diffExcludes)
    if (-not [string]::IsNullOrWhiteSpace($commitPatch)) {
        $sections.Add("=== COMMITTED DIFF ($resolvedBase..$resolvedHead) ===`n$commitStat`n`n$commitPatch")
    }
}

$stagedPatch = Invoke-GitFiltered -GitArgs (@('diff', '--cached') + $diffExcludes)
if (-not [string]::IsNullOrWhiteSpace($stagedPatch)) {
    $sections.Add("=== STAGED DIFF ===`n$stagedPatch")
}

$unstagedPatch = Invoke-GitFiltered -GitArgs (@('diff') + $diffExcludes)
if (-not [string]::IsNullOrWhiteSpace($unstagedPatch)) {
    $sections.Add("=== UNSTAGED DIFF ===`n$unstagedPatch")
}

$untrackedList = Invoke-GitFiltered -GitArgs @('ls-files', '--others', '--exclude-standard')
if (-not [string]::IsNullOrWhiteSpace($untrackedList)) {
    $untrackedFiltered = @($untrackedList -split "`r?`n" | Where-Object {
        -not [string]::IsNullOrWhiteSpace($_) -and
        $_ -notmatch '(^|/)(node_modules|bin|obj|dist|backups|resources)/'
    })
    if ($ScopeFiles.Count -gt 0) {
        $untrackedFiltered = @($untrackedFiltered | Where-Object {
            $u = $_
            $ScopeFiles | Where-Object { $u -like "$_*" -or $u -eq $_ }
        })
    }
    if ($untrackedFiltered.Count -gt 0) {
        $sections.Add("=== UNTRACKED FILES (inspect directly in $RepoPath) ===`n" + ($untrackedFiltered -join "`n"))
    }
}

$combinedDiff = if ($sections.Count -gt 0) { Redact-SensitiveText -Text ($sections -join "`n`n") } else { "(No diff detected; inspect requested scope files directly in $RepoPath)" }

$prevBlock = ""
if (-not [string]::IsNullOrWhiteSpace($PreviousFindingsFile) -and (Test-Path $PreviousFindingsFile)) {
    $prevBlock = "`n<PREVIOUS_FINDINGS>`n" + (Get-Content $PreviousFindingsFile -Raw -Encoding UTF8) + "`n</PREVIOUS_FINDINGS>"
}
$regBlock = ""
if (-not [string]::IsNullOrWhiteSpace($RegressionSummaryFile) -and (Test-Path $RegressionSummaryFile)) {
    $regBlock = "`n<TEST_SUMMARY>`n" + (Get-Content $RegressionSummaryFile -Raw -Encoding UTF8) + "`n</TEST_SUMMARY>"
}

$schemaPath = Join-Path $PSScriptRoot "review-schema.json"
$prompt = @"
You are Agent 2 (Independent Reviewer) for ZhongWenHub.
Mode: $ReviewMode | Sandbox: read-only | Repo: $RepoPath | Branch: $($gitState.Branch) | Base SHA: $resolvedBase | Head SHA: $resolvedHead.
RULES:
- Do NOT modify any source code.
- Inspect staged, unstaged, and untracked files directly in $RepoPath as needed.
- Each finding MUST include: finding_id, severity (P0|P1|P2|P3), file_path, line_range (function/line), evidence, root_cause, recommended_fix (exact file, function, logic condition, API/DTO/SQL, concrete fix, test to run), required_regression_test.
- No generic advice, no out-of-scope refactors, no full-file rewrites.
- Flag any write/migration/drop targeting ZhongWenHub_Dev.
- Return ONLY valid JSON matching the schema with base_sha="$resolvedBase" and head_sha="$resolvedHead". Verdict must be BLOCKED if any P0 or P1 finding exists.
$prevBlock$regBlock
<REVIEW_CHANGES>
$combinedDiff
</REVIEW_CHANGES>
"@

$resultJson = Invoke-CodexSandboxed `
    -WorkingDir $RepoPath -PromptText $prompt -SchemaPath $schemaPath -OutputFile $rawOut `
    -Model $config.reviewer.model -ReasoningEffort $reasoning `
    -TimeoutSeconds ([int]$config.reviewer.timeoutSeconds)

$null = Test-ReviewOutputValid -JsonText $resultJson -ExpectedHeadSha $resolvedHead -ExpectedBaseSha $resolvedBase
Write-Output $resultJson
