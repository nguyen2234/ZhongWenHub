# ZhongWenHub — Acceptance Workspace Rules

## Workspace and Git
- Work only in `D:\ZhongWenHub`; do not create worktrees or clones.
- Use the current feature/integration branch for changes. Do not merge into `main` unless the user explicitly asks.
- Preserve unrelated user changes. Commit and push completed acceptance regions when the region is verified.

## Agent responsibilities (P04+ Codex Multi-Agent Workflow)
- **Codex — Lead Agent**: Full authority to read and edit source code, review and create implementation plans, spawn/assign/coordinate Sub-agents, run terminal/build/test commands, start backend/frontend for testing, run Playwright browser QA and isolated SQL tests, review Sub-agent code and test results, update acceptance reports, commit and push to GitHub, and close acceptance phases when acceptance criteria are met.
- **Sub-agent — Implementation Agent**: Allowed to audit source, edit Frontend/Backend/tests, run build/lint/tests, run browser and SQL tests, and report results to the Lead Agent. Prefer `GPT-6 Luna` when actually available in Codex. Operates strictly within the scope assigned by the Lead Agent.
- **Antigravity**: Optional agent, no longer the sole implementation agent; handoff of implementation plans to Antigravity is not required.
- **Workflow (from P04 onward)**:
  1. Codex reviews and creates the implementation plan.
  2. Sub-agent executes `REPORT FIRST` audit.
  3. Codex approves implementation scope per project owner-approved requirements.
  4. Sub-agent implements source changes and runs tests.
  5. Codex performs independent review.
  6. Sub-agent resolves blockers if any.
  7. Codex updates acceptance reports, commits, and pushes.
  8. Close phase acceptance when all acceptance criteria are satisfied.
- Routine implementation actions within the approved scope do not require per-step project owner confirmation. Do not advance to the next acceptance phase without project owner permission.

## Acceptance sequence
- REPORT FIRST, FIX AFTER APPROVAL: perform the report once per phase. An existing findings report plus owner-approved scope satisfies the report and approval gates; do not repeat the audit or request approval for each technical defect. REPORT FIRST does not prohibit creating/fixing tests, fixtures, runtime startup, or evidence collection. Approved batch scope covers in-scope technical fixes; request approval only for major business changes or scope expansion.
- During approved QA, Codex and Sub-agents may create Playwright specs, repair stale selectors, inspect the DOM, create QA fixtures/accounts, start/restart FE/BE, execute browser CRUD, write only to verified isolated test databases, run API/SQL integration, fix discovered in-scope defects, and update findings. Missing tests, selectors, fixtures, browser flow, SQL read-back, evidence, or a fixable failing test are work in progress, not final blockers.
- Report BLOCKED only after reasonable in-scope remediation has been attempted and a genuine obstacle remains beyond available authority/tools. Distinguish IMPLEMENTATION/QA IN PROGRESS from FINAL ACCEPTANCE; insufficient evidence prevents PASS but does not prevent continued work. Preserve DatabaseSafetyGuard, authorization, ownership, validation, and real runtime assertions.
- Follow the current P00–P09 plan at the top of `docs/acceptance/GRADUATION_DEMO_ACCEPTANCE.md`; older QA/H01–H03 instructions in the history are reference only. Execute one assigned business phase at a time, then report evidence and wait for permission before advancing to the next phase.
- Each phase requires real browser interactions (login, click, type, submit, confirm, refresh, logout/login using separate role accounts) with correct final URL, heading and actual results. Route rendering, direct API calls and SQL writes cannot replace the UI steps. API/SQL read-back and technical regression supplement them. Use test-only fixtures for preconditions, not pre-seeded results of the operation under test.
- Prefer practical, minimal demo behavior suitable for a graduation project; remove obsolete blockers after verifying dependencies. Preserve necessary security, authorization, publishing, quota and financial constraints. Do not use fake success responses, mock UI/network results, fabricated academic corpus or real money in QA. Clearly label sandbox financial data and any blocked test.
- Do not run old full integration loops on a known incomplete corpus. Keep failures visible; run full technical acceptance when an approved representative fixture is available. Demo readiness and full technical acceptance have separate verdicts. Do not bypass execution policy or run two agents editing the same files simultaneously without coordination.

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
