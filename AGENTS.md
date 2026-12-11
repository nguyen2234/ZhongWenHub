# ZhongWenHub — Acceptance Workspace Rules

## Workspace and Git
- Work only in `D:\ZhongWenHub`; do not create worktrees or clones.
- Use the current feature/integration branch for changes. Do not merge into `main` unless the user explicitly asks.
- Preserve unrelated user changes. Commit and push completed acceptance regions when the region is verified.

## Agent responsibilities
- Codex Local is REVIEWER & PLANNER ONLY: inspect committed source/diffs, reports and evidence, identify root causes and risks, write a prioritized implementation/test plan, and review Anti's completed changes. Read-only for application source, DB, runtime and working tree; no implementation, migration, service restart, browser QA that changes data, or source commit/push. Plan/review in chat by default; documentation updates only when explicitly assigned and coordinated with Anti.
- Antigravity is the sole implementation and QA agent: perform real browser audit, prepare isolated QA data, report findings, implement user-approved plans, retest, commit and push verified source and reports. Codex Cloud remains paused.
- Workflow: Anti audit/report → Codex review/plan → user approval → Anti implementation & browser/technical QA → Codex diff/evidence review → user acceptance. Do not self-approve or independently advance phases. Review only stable commits; no simultaneous source writers, no new worktree. If Anti is completing an already approved P03-B, let that work finish before Codex reviews it.
- This allocation supersedes the prior Codex-only implementation handoff; all DB/security and report-first rules remain in force.

## Acceptance sequence
- REPORT FIRST, FIX AFTER APPROVAL: for P02 supplemental cases and P03–P09, audit with real browser interactions first; write and push `docs/acceptance/Pxx_FINDINGS.md`, update the phase table and stop for user approval. During audit, do not change application source, schema, policies or business configuration; only isolated QA data, local test scripts and reports are permitted. Do not stage unrelated source changes. After explicit approval, remediate approved findings, retest and update the same report. This gate overrides earlier instructions to fix immediately.
- Follow the current P00–P09 plan at the top of `docs/acceptance/GRADUATION_DEMO_ACCEPTANCE.md`; older QA/H01–H03 instructions in the history are reference only. Execute one assigned business phase at a time, starting P00, then report evidence and the next phase.
- Each phase requires real browser interactions (login, click, type, submit, confirm, refresh, logout/login using separate role accounts) with correct final URL, heading and actual results. Route rendering, direct API calls and SQL writes cannot replace the UI steps. API/SQL read-back and technical regression supplement them. Use test-only fixtures for preconditions, not pre-seeded results of the operation under test.
- For each phase: Anti audit, findings report, report commit/push, Codex review/plan, user approval, Anti approved fix, browser retest, affected regression, evidence, commit/push, Codex review, user acceptance. Update the phase progress table in the current plan. Prefer practical, stable demo behavior; remove obsolete blockers after verifying dependencies. Preserve necessary security, authorization, publishing, quota and financial constraints. Do not use fake success responses, mock UI/network results, fabricated academic corpus or real money in QA. Clearly label sandbox financial data and any blocked test.
- Do not run old full integration loops on a known incomplete corpus. Keep failures visible; run full technical acceptance when an approved representative fixture is available. Demo readiness and full technical acceptance have separate verdicts. Do not bypass execution policy or run two agents editing the same workspace.

## Database and security
- `ZhongWenHub_Dev` and production databases are zero-write during testing.
- Run migrations, seed, integration tests, and E2E only against isolated test/disposable databases such as `ZhongWenHub_Test`.
- Preserve authentication, authorization, transaction integrity, secrets, and API keys. Never commit `.env`, credentials, or secrets.

## Required checks
- Frontend: `cd Fontend && bun run lint && bun run build && bun test src/tests`.
- Backend: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj`.
- Run integration/E2E only with an explicitly isolated test database.

## Brand
- Keep ZhongWenHub Light & Friendly Burgundy identity: primary `#641C2B`, primary dark `#48121E`, secondary `#863447`, accent `#F7EDF0`, app background `#FAF9F7`, surface `#FFFFFF`, text `#292527`, muted `#777176`, border `#E8E2E4`.
- Do not use bright red `#E60012` as a brand color or large dark blue/black backgrounds.
