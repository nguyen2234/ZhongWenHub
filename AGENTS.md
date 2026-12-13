# ZhongWenHub — Codex Local Workflow

## Authority and workspace
- Work in `D:\ZhongWenHub` on the active authorized feature branch. No worktrees/clones, reset/clean/stash, force-push, accidental overwrite, or PR merge.
- The user's current task and explicit authorization control phase order and scope. Continue authorized independent work without per-step approval; pause only for a material product decision or a genuine external blocker.
- Preserve unrelated local changes. Stage explicit files only; never commit secrets, local env files, QA artifacts, or PII.

## Execution loop
1. Read the current issue and only the relevant existing findings/checkpoint. Check branch, working tree, running services, and DB target.
2. Make the smallest coherent batch; run the most targeted useful checks. Reuse healthy FE/BE processes and valid fixtures. Don't repeat passing tests unless a change can affect them.
3. For behavior, security, schema, or cross-layer changes, add/run focused integration, browser, and SQL read-back checks as applicable. Browser acceptance uses real UI actions and separate role accounts; API/SQL evidence supplements UI, never fabricates tested results.
4. Fix in-scope failures. After three reasonable attempts, record a concrete blocker and continue independent tasks. Keep failures visible; never weaken assertions to claim PASS.
5. Update the existing checkpoint/issue with concise evidence, exact commands, outcome and commit. Commit and push verified coherent batches; keep PR unmerged and issues open until their actual criteria pass.
6. Run broad suites once at the end of a batch/release boundary, or when impact warrants it. Distinguish implementation progress from final acceptance.

## Data and safety
- Before any write, verify runtime environment and database identity. Use only a dedicated disposable database explicitly isolated for this run (for example `ZhongWenHub_MigrationVerify_*`); `ZhongWenHub_Dev`, production, and shared databases are read-only. Never bypass `DatabaseSafetyGuard`.
- Migrations, seed, integration tests and E2E must target that isolated database. Keep real user data out of commits and logs.
- No real payments, email, paid external provider calls, or credential/token output. Sandbox financial tests must use synthetic data and real application workflows.
- Preserve authentication, RBAC, ownership, validation, transaction integrity, quotas and audit controls.

## Commands and quality
- Frontend targeted: `cd Fontend; bun test src/tests/<focused-file>`; use `bun run lint`, `bun run build`, and `bun test src/tests` at appropriate batch/release boundaries.
- Backend targeted: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --filter <focused-filter>`; run full unit/integration suites at batch/release boundaries.
- Playwright: set `PLAYWRIGHT_BASE_URL` to the FE origin whose proxy targets the verified isolated API. Never send bearer tokens to port 5000/shared API. Keep browser and DB writes serialized when sharing fixtures.
- Keep the brand palette burgundy `#641C2B`, dark `#48121E`, secondary `#863447`, accent `#F7EDF0`, background `#FAF9F7`, white surface and neutral text.

## Documentation precedence
- This file is the sole active repository workflow. Older Antigravity/Cloud/Local handoffs, multi-agent/report-first gates, phase-by-phase owner waits, and duplicate checklists are historical references only; they do not control execution. Preserve their evidence and business requirements, mark superseded workflow text, and edit existing reports instead of creating duplicates.
- Do not re-audit a whole project when a current checkpoint answers the question. Measure elapsed time from actual command output/logs; don't present estimates as measurements.
