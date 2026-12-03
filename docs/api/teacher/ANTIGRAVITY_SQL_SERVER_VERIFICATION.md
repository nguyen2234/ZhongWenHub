# Teacher Backend V2 — SQL Server verification (F-10)

## Goal and scope
Antigravity performs independent SQL Server QA, not a backend rewrite. Baseline remediation commit reported: 63c8a19; 463 unit tests passed. Verify actual origin history and record full SHA. Use only D:\ZhongWenHub and existing feature/teacher-backend-v2 branch. Read AGENTS.md and docs/api/teacher/CODEX_LOCAL_FINAL_REVIEW.md. Fetch and fast-forward only if safe; preserve unrelated untracked docs/qa/content-manager/. No new worktree, clone, branch, reset, stash, merge or force push. Do not edit Fontend/. Codex Cloud may work separately on frontend; do not alter its branch.

## Safety gate — mandatory before any database write
Zero-write Dev and Production, including application startup that might seed or migrate. Inspect integration fixtures, environment variables, connection resolution, startup hooks and effective server/database identity using read-only checks. Never log credentials or connection strings. Only use a demonstrably isolated, disposable SQL Server test database named ZhongWenHub_Test (or separately approved isolated test database) with explicit authorization for the actual target and required operations. A Test suffix alone is not proof. This task authorizes planning and read-only verification, not destructive resets or writes to an unverified target. If authorization or isolation is missing, stop database-write phase, report exact blocker and requested approval; continue static checks. No changes to global SDK/runtime/provider/config or credentials; report missing .NET 10 runtime rather than silently installing it. Never run EnsureDeleted, DROP DATABASE or restore over an existing database without separate explicit authorization.

## Phase 1 — static and tooling checks
Verify migration chain: 20261202120643_T01PreserveTeacherClassHistory; 20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete; 20261203013952_T03ToT11TeacherBackendV2; any corrective migrations actually present. Inspect source/designer/snapshot, Up/Down SQL, AllMigrations.idempotent.sql, T02_LegacyDuplicatePreflight.sql and T03ToT11_LegacyDuplicatePreflight.sql. Verify Git tracking, nonempty scripts, SQL Server syntax, filtered index predicates, FK NO_ACTION, rowversion, migration history guards, legacy data preservation, rollback, and no pending model changes using matching runtime if available. Check all integration test fixtures for accidental Dev/Production access. Build solution and run full unit suite once; report actual count (463 is reported baseline, not assumed). Preserve original attendance regression test. Do not rerun unchanged commands indefinitely.

## Phase 2 — read-only preflight
On authorized test target only, inspect identity, schema and migration history; run both read-only duplicate preflight scripts against the appropriate existing schema, accounting for migration order and missing columns. Report duplicate groups, affected row counts and linked attendance where relevant, without personal data. Do not run preflight on Dev/Production by default. Never delete, merge or rewrite legacy records to satisfy constraints. If duplicates are found, report diagnostic and block unsafe migration; use separately seeded synthetic fixtures for negative tests only after write authorization.

## Phase 3 — SQL Server runtime QA (only after safety gate)
On authorized isolated test database, verify migration application in chain, including legacy fixture migration from pre-T01 state and clean installation where feasible. Check migration history, actual SQL catalog indexes/filters/FKs/rowversion, backfill, duplicate fail-fast and rollback with no partial changes. Verify generated idempotent script on already migrated test schema and down/up on disposable synthetic data only when specifically authorized; never downgrade real data. Record commands, exit codes and actual assertions. Do not confuse EF InMemory tests with relational verification.

## Phase 4 — targeted integration
Prioritize F-10 and relational risks:
- Calendar GET-only and Teacher/Student RBAC; concurrent schedule confirmation and competing mutations; no duplicate sessions; immutable schedule after enrollment, including paused/suspended/ended members.
- Package Admin approval before publication; enrollment capacity race, duplicate prevention, atomic membership/schedule creation, retries and rollback.
- Attendance correct class/student/session/date; multiple sessions same day; unique upsert, legacy null ScheduleId preservation and archive restrict behavior.
- Class-scoped suspension and private notes ownership; no suspended homework submission/result access according to accepted contract.
- Curriculum system read-only, independent copy and pinned class snapshot.
- Whole-class/individual assignment scope, exact deadline boundary, unpublished grade privacy, publication/statistics consistency.
- Recipient/event notification uniqueness and retry/failure boundaries; safe AI errors, Admin alert and teacher support integration (mock provider; no paid external AI calls).
- Dashboard and cross-role consistency; archive preserves history.
Reuse existing integration tests; identify missing coverage, add focused regression tests only if needed for QA and safe execution. Do not claim all flows executed if only static review or partial tests ran.

## Phase 5 — delivery
Antigravity is QA reviewer. Report verified defects with file/line, severity, reproducible evidence, minimal fix and regression test. Do not change business source or committed migrations; hand verified defects to Codex Local. If adding QA-only tests or documentation, keep scoped changes uncommitted for review; do not automatically commit/push. Do not alter unrelated files. Verify git status, git diff --check, staged diff and one worktree.

Report in Vietnamese: full reviewed SHA; environment/runtime; safety gate and actual database target (redacted); migration chain and preflight results; build/unit/relational results with PASS/FAIL/SKIPPED/NOT RUN/NOT VERIFIED counts; runtime versus static evidence; remaining gaps, P0/P1 findings and deployment blockers; F-10 status; Frontend unchanged. Verdict SQL VERIFIED / PARTIALLY VERIFIED / BLOCKED / CHANGES REQUESTED. Only close F-10 if required SQL Server runtime checks actually pass; deployment to Dev/Production remains separate and pending. Stop after QA, no agent loop.
