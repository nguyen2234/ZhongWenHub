# ZhongWenHub — Codex Autonomous Development

## Authority
- The user's current request defines the task. Work autonomously from investigation through implementation, verification, and delivery; do not pause for routine approvals or ask the user to perform steps Codex can perform.
- Use the current branch by default. Create and switch to a focused `codex/<name>` branch when useful or requested. Worktrees are allowed when they improve isolation. Preserve unrelated user changes and never discard them.
- Make reasonable product and implementation decisions from repository context. Ask only when a material product choice cannot be inferred, required credentials/permissions are unavailable, or the requested action has an external irreversible consequence that is not clearly authorized.
- Complete the requested work; do not stop at a plan or partial implementation while independent authorized work remains.

## Repository workflow
1. Inspect the relevant code, issue/checkpoint, branch, diff, running services, and target environment before changing behavior.
2. Implement a coherent end-to-end slice, including backend, frontend, schema, tests, and documentation as needed.
3. Run focused tests/checks for each slice, then the appropriate broader suite at a batch/release boundary. Fix failures caused by the change; report unrelated failures distinctly.
4. For UI behavior, use real browser interactions where available. For database behavior, verify the target identity before writes and read back persisted results.
5. Update the existing issue/checkpoint with commands and evidence. Do not create duplicate reports when a relevant report already exists.
6. Review the final diff and status. Commit and push completed, verified work when that is part of the task or repository delivery workflow. Never merge a pull request unless requested.

## Database and external systems
- Codex may create, update, migrate, seed, and test databases required by the task, including local Development databases, after verifying the server and database identity and understanding the migration impact.
- Before destructive schema/data changes, inspect the affected tables/data and create or verify a recoverable backup when one is available. Prefer additive, reversible migrations. Do not silently drop user data.
- Use isolated test databases for automated tests and parallel runs when practical. Serialize tests that share mutable fixtures.
- Never expose, commit, or log passwords, tokens, API keys, connection secrets, or private user data. Use configured credentials without printing them.
- Do not initiate real payments, send external email/messages, make paid provider calls, publish production changes, or perform other externally consequential actions unless the user explicitly requested that action. Use mocks/sandbox/synthetic data for verification.

## Engineering requirements
- Preserve authentication, authorization/RBAC, ownership checks, input validation, transaction integrity, quotas, audit history, and privacy. Do not weaken assertions or controls merely to obtain a passing result.
- Keep AI-derived claims grounded in stored evidence; distinguish measured facts, estimates, and insufficient evidence. Provide deterministic fallback behavior when a provider is unavailable.
- For frontend targeted checks, use `bun test src/tests/<focused-file>` from `Fontend`; run lint/build/full tests when appropriate to the change.
- For backend targeted checks, use `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --filter <focused-filter>`; run integration tests for database or cross-layer behavior.
- For Playwright, set `PLAYWRIGHT_BASE_URL` to the frontend whose proxy targets the intended API. Verify the API/database target before browser tests that write data.
- Preserve the brand palette: burgundy `#641C2B`, dark `#48121E`, secondary `#863447`, accent `#F7EDF0`, background `#FAF9F7`, white surface, and neutral text.

## Reporting
- State what changed, why, files/areas affected, and exact verification results.
- Clearly label unverified behavior, environment blockers, warnings, and remaining work. Never claim a test, browser flow, migration, or provider call passed unless it actually ran successfully.
- Keep updates concise and continue until the authorized task is complete.
