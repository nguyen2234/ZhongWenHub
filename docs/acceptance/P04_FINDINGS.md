# P04 — Classes & Attendance — Audit Findings (REPORT FIRST)

## P04 resumed runtime update (2026-12-12)

- Targeted desktop Playwright run: **8 passed, 1 failed** on guarded `Testing` / `ZhongWenHub_Test`. Browser UI performed Teacher class creation/edit, enrollment and duplicate check, official schedule generation, attendance creation/edit/reload, archive eligibility/persistence, and Teacher B ownership denials. Attendance SQL read-back confirmed one row (`LATE`) for the actual Student, class, and dated session after the edit.
- Confirmed remaining UI defect/evidence gap: Student sidebar button `Lớp học của tôi` leaves the browser at `/dashboard` instead of `/classes`. The Student `my-enrolled-classes` endpoint did return the browser-created class. This needs root-cause remediation and a rerun; Student detail/schedule access and outsider UI checks are therefore not accepted.
- The class detail tab test was corrected to open the browser-captured ClassId directly, avoiding incidental list pagination; it now passes. Full P04 remains **IMPLEMENTATION/QA IN PROGRESS — NOT FINAL PASS**. Invalid-status rejection, duplicate/concurrent attendance integrity, and archived-history SQL checks remain outstanding.

## P04-E implementation/QA progress (2026-12-12)

The project owner approved the complete P04 batch. Workflow rules were clarified in `AGENTS.md` and this tracker: existing findings satisfy REPORT FIRST, and missing tests/evidence are active QA work. A dedicated real-browser spec was added at `Fontend/e2e/p04-classes-attendance-acceptance.spec.ts`.

Latest targeted run against the verified `ZhongWenHub_Test` database: **4/4 PASS**. It verifies the database guard, Teacher A login and class creation, class detail route/header, schedule and attendance tabs, and Student denial of the teacher management API. This is progress evidence only. Full continuous enrollment, schedule creation/confirmation, Student class visibility, attendance save/edit/reload, archive/history read-back, and Teacher B ownership checks remain to be executed before final acceptance.

**Audit date:** 2026-12-11 `n**Workspace/branch:** `D:\\ZhongWenHub`, `integration/zhongwenhub-consolidated` `n**HEAD audited:** `7b2f1959802bc8f6c43f018e314482ad35468af4` `n**Database policy:** no writes to `ZhongWenHub_Dev` or production. Runtime SQL used only the approved isolated `ZhongWenHub_Test` database.

## Scope

P04-01 class management, P04-02 enrollment and schedule confirmation, P04-03 student classroom visibility, P04-04 attendance, plus archive/history and cross-role authorization. This is an audit only; application source, schema, policy and tests were not changed.

## Case status

| Case | Status | Evidence / limitation |
|---|---|---|
| P04-01 create/edit/archive class | BLOCKED | Source review confirms teacher class CRUD and soft archive endpoints in `TeacherClassesController`/`TeacherClassService`; real browser create/edit/archive and SQL read-back not executed. |
| P04-02 enroll student and prevent duplicate | BLOCKED | Service contains active-member checks and DB unique `(ClassId, StudentId)` protection; cross-role browser flow and concurrent SQL evidence not executed. |
| P04-02 schedule update/confirm/generate | BLOCKED | `POST /api/v1/teacher/classes/{classId}/schedules/confirm` calls `GenerateOfficialScheduleAsync`; FE connection and real confirmation/read-back remain unverified. Existing service immutability/conflict rules require targeted testing. |
| P04-03 student classroom visibility | BLOCKED | Student-scoped queries filter active enrollment and non-archived classes in `TeacherClassService`; Student browser login, refresh and ownership isolation not executed. |
| P04-04 attendance valid statuses and history | REQUIRED | `TeacherAttendanceService` accepts PRESENT/ABSENT/LATE/EXCUSED and upserts by session/date. Invalid status is silently converted to `PRESENT` (lines 184–192), which hides client errors and violates validation expectations. Return a 4xx validation error instead and add unit/API coverage. Browser attendance save/refresh and SQL uniqueness were not executed. |
| Archive/history preservation | BLOCKED | Implementation documents soft archive and preservation of dated sessions/attendance/submissions; archive eligibility and historical read-back require browser + isolated SQL evidence. |
| Cross-role authorization/ownership | BLOCKED | Controller/service ownership checks are present; negative Teacher/Student and second-teacher attempts require real authenticated browser/API evidence. |

## Verified source observations

- `TeacherClassesController` exposes class CRUD, schedule retrieval/update, and schedule confirmation. Confirmation delegates to `TeacherClassService.GenerateOfficialScheduleAsync`.
- `TeacherClassService` preserves dated schedules and attendance links while replacing weekly templates, prevents schedule changes after confirmation/member activity, and soft-archives classes while preserving history.
- `TeachingClassMember` has a unique `(ClassId, StudentId)` index. Attendance has unique session/date indexes covering concurrent duplicate writes.
- `TeacherAttendanceService` validates class ownership and active members and updates existing records idempotently, but currently normalizes an unknown status to `PRESENT` instead of rejecting it.
- FE attendance types expose exactly four valid statuses. Static search did not find a FE call to the schedule confirmation endpoint; this is an evidence gap requiring browser/network verification before declaring UI coverage.

## Findings and disposition

### P04-A01 — Invalid attendance status is silently accepted (P1, REQUIRED)

**Trigger:** submit an attendance record whose status is outside `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`. `n**Actual:** service changes it to `PRESENT` and persists it. `n**Expected:** reject the request with a clear validation error; do not write a record. `n**Minimal fix:** replace fallback assignment with a validation exception/typed 4xx response; preserve ownership, active-member, upsert and unique-index behavior. Add unit and targeted API/integration tests.

### P04-A02 — Schedule confirmation UI linkage unproven (P2, REQUIRED FOR ACCEPTANCE)

The backend endpoint exists, but static FE search did not identify a direct service call. Treat this as an evidence gap/UI-MISSING risk until a real teacher browser flow and network trace proves confirmation is reachable and persists official dated sessions. If the UI truly lacks the action, add only the minimal existing-service call/button; do not redesign scheduling.

## Required remediation plan (after scope approval)

1. Backend: reject unknown attendance status with 400/validation payload; add regression tests for all four valid statuses, invalid status, ownership and duplicate/upsert behavior.
2. FE/API linkage: trace `ClassScheduleTab` and teacher portal service. Wire the existing confirmation endpoint only if browser audit confirms the action is missing; surface API errors in the existing UI.
3. Run isolated SQL tests for duplicate enrollment, concurrent attendance, schedule generation idempotency, archive/history preservation and ownership.
4. Run real Playwright flows with separate Teacher and Student contexts: create class → enroll → confirm schedule → Student visibility → attendance save/refresh → archive and historical read-back; include negative ownership and invalid-status cases.
5. Required regression: `bun run lint`, `bun run build`, `bun test src/tests`, and `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj`.

## Remediation review (HEAD `c6bcd7c971466f1b117a436d2a85cc08c1779660`)

- P04-A01: **REMEDIATED in source**. Invalid attendance status now raises a validation exception before persistence; unit coverage confirms no record is written. Full backend unit suite: 545/545 PASS.
- P04-A02: **REMEDIATED in source**. Teacher schedule tab now calls the existing confirmation endpoint, reports errors, and reloads schedules after success. FE lint/build passed; targeted FE contracts passed 30/30.
- Remaining acceptance evidence: real browser create/enroll/confirm/student visibility/attendance/archive flow, isolated SQL read-back/concurrency, and negative ownership checks. These were not available in this review turn.

**Current verdict: CHANGES REQUIRED / BLOCKED FOR FINAL ACCEPTANCE.** Source remediation is present at `c6bcd7c`, but P04 cannot be marked PASS until the remaining browser and isolated SQL evidence is collected. Do not advance to P05.

## P04-B runtime closure attempt (2026-12-11)

- FE lint: PASS (0 errors; existing warnings only).
- FE build: PASS.
- FE tests: **615/615 PASS**.
- Backend unit tests: **545/545 PASS**.
- SQL environment guard: PASS; server `DESKTOP-CFII6FK\\SQLEXPRESS`, database `ZhongWenHub_Test`.
- Targeted SQL integration: **8/9 PASS**. The sole failure is `TeacherEnrollmentRetryTests.AddMember_WithSqlRetryEnabled_EnrolsOnce` during teardown when EF removes the tracked class before the required member relationship is fully detached. The assertions before teardown pass: enrollment succeeds, duplicate enrollment is rejected, and exactly one active member remains. This is still a failing required runtime test and needs a test cleanup fix before closure.
- Browser environment guard: PASS (`Testing` / `ZhongWenHub_Test`). A complete authenticated Teacher A / Teacher B / Student Playwright flow with operation evidence was not completed in this run, so browser acceptance remains unproven.

**P04-B verdict: BLOCKED — CHANGES REQUIRED.** Resolve the isolated test teardown failure and collect the required real cross-role browser evidence. Do not advance to P05.

## P04-B runtime QA review (2026-12-11)

- Database safety: PASS. SQL Server `DESKTOP-CFII6FK\\SQLEXPRESS`, database `ZhongWenHub_Test`, Testing environment; no Dev/production writes observed.
- FE full regression: PASS, 615/615 tests. Lint/build remain PASS with existing warnings.
- BE unit regression: PASS, 545/545 tests.
- Targeted SQL/integration: **8/9 PASS**. The only failure is teardown in `TeacherEnrollmentRetryTests`: removing a tracked class before dependent members causes an EF conceptual-null exception. Functional assertions before teardown pass (enrollment, duplicate rejection, one member). This still prevents a clean targeted-suite acceptance result.
- Browser cross-role acceptance: **BLOCKED**. Runtime backend/frontend were started on Testing, but no approved QA credentials were available to complete authenticated Teacher/Student UI flow. Existing mocked/route-smoke tests are insufficient evidence for P04 business acceptance.

**P04-B verdict: BLOCKED — DO NOT CLOSE P04.** Remaining actions are to run the authenticated real browser flow with separate Teacher A/Teacher B/Student accounts and resolve or explicitly isolate the integration test teardown failure before final acceptance. Do not advance to P05.

## P04-E direct execution update (2026-12-12)

- Dedicated Playwright `p04-classes-attendance-acceptance.spec.ts`: **4/4 PASS** against the guarded `ZhongWenHub_Test` runtime. The current assertions cover Teacher A login, class creation/edit persistence, schedule row creation, enrollment and duplicate row-count stability, detail tabs, and Student denial of the teacher API.
- FE-12.1 stale selector remediation: admin login was added and the table locator now accepts the actual rendered `table` element when the page does not emit `.mgmt-table-card`. The full five-test suite still requires a complete rerun; this is a test selector correction, not a production UI change.
- `bunx tsc --noEmit`: PASS. `git diff --check`: PASS.
- The required continuous flow remains incomplete: exact ID carry-over, official schedule confirmation and dated session read-back, Student visibility of the created class, attendance save/edit/reload, archive/history, Teacher B ownership, and SQL read-back tied to browser-created IDs. Therefore P04 remains **IMPLEMENTATION/QA IN PROGRESS — NOT FINAL PASS**.
- The first confirmation attempt returned HTTP 400: `Lớp học phải có ngày kết thúc hợp lệ (>= ngày bắt đầu) để sinh lịch giảng dạy chính thức.` Root cause was a test-created open-ended class, which is valid for class management but cannot generate dated official sessions. The UI fixture now supplies a bounded date range; the repeated real UI flow succeeded. This was a test-fixture issue, not a business-validation defect.

## P04-E follow-up verification (2026-12-12)

- Backend unit tests: 545/545 PASS using `--no-build` while the running API held output assemblies.
- Dedicated P04 Playwright: 4/4 PASS on the Test database after entering a bounded class date range through the UI and capturing/searching the browser-created ClassId.
- SQL read-back verified a browser-created class on `ZhongWenHub_Test` with schedule confirmation enabled, seven schedule rows, and six dated sessions. The Test database guard passed before browser execution.
- FE-12.1: all five cases PASS. Admin sorting now uses its accessible column header; admin mobile assertions target `.a02-mobile-list`; Grammar asserts its actual desktop table and `.cs-mobile-list`; role-specific pages log in with configured test accounts. These were test selector/auth corrections; no production UI changes were made.
- Required frontend lint, build, and unit suite passed (615/615); backend unit suite passed (545/545). Full FE-12.1 Playwright rerun: 5/5 PASS.
- Still unverified: Student visibility of the created class/schedule, Teacher B ownership, attendance save/edit/reload with SQL read-back, archive/history behavior, repeated-confirmation/conflict checks, and related data integrity.
- Current disposition: **IMPLEMENTATION/QA IN PROGRESS — NOT FINAL PASS**. Do not advance to P05.

## Owner-authorized P04 resume — runtime update (2026-12-12)

- Owner directive resumes P04 and authorizes direct transition to P05 once P04 is complete. Codex executed directly without sub-agents. P06 and VIDEO-ENH are deferred; their implementations/evidence remain intact.
- Fixed attendance modal save ordering so its success confirmation remains visible for the designed delay before close and parent refresh. Real browser save → refresh → edit → save → refresh shows persisted LATE selection.
- Fixed class archive error handling: failed archive requests now remain in the confirmation dialog with an accessible error message instead of becoming an unhandled rejection. Real UI attempt to archive the active enrolled class was rejected and the class remained present after refresh.
- Dedicated P04 desktop browser spec: **6/6 PASS** on the verified Testing / `ZhongWenHub_Test` runtime. It covers class create/edit, enrollment and duplicate prevention, schedule confirmation, attendance save/edit/refresh, Student class/schedule visibility after refresh, outsider exclusion, Student denial of Teacher API, and ineligible active-class archive rejection.
- SQL read-only read-back against the actual browser-created IDs confirms the generated dated session is associated to the class and there is exactly one attendance row for the enrolled Student/session, with the final status `LATE`.
- Backend service tests already cover ownership denial, archive eligibility and history preservation, attendance status validation/upsert, and archive transaction behavior. The configured runtime credentials have no Teacher B account. Successful archive/history SQL verification and authenticated Teacher B browser isolation remain unclosed; no claim of final P04 acceptance is made.
- Changes in this batch: `ClassAttendanceModal.tsx`, `TeacherClassDetailPage.tsx`, `p04-classes-attendance-acceptance.spec.ts`. No schema or migration changes. No Dev/production writes.
- Current verdict: **IMPLEMENTATION/QA IN PROGRESS — NOT FINAL PASS**. Continue remaining P04 ownership/archive and integrity evidence, then proceed directly to P05 as authorized.

## Owner directive follow-up — closure evidence (2026-12-12)

- Extended the Teacher B scenario to try class detail, edit, schedule read/update/confirmation, enrollment, attendance and archive against Teacher A's actual browser-created class. Each protected mutation/read returned 403/404. As Teacher A, re-read members, schedules and attendance before/after and verified collection counts were unchanged.
- Final dedicated desktop P04 Playwright run: **9/9 PASS** on the Testing runtime guarded to `ZhongWenHub_Test`. It includes Teacher A class create/edit, enrollment and duplicate prevention, schedule confirmation and Student schedule visibility/refresh, attendance create/edit/refresh, outsider isolation, rejected archive of an active class, Teacher B ownership denial and no-change read-back after denied requests, and eligible empty-class archive persistence.
- SQL read-only verification of browser-created rows confirmed the active class remained active with one enrollment, seven dated sessions, and one `LATE` attendance row; a separate eligible empty class persisted as archived with no enrollment/session/attendance history. Existing service/integration coverage verifies historical row preservation and foreign-key relationships.
- Targeted backend unit tests: **35/35 PASS** (`TeacherAttendanceServiceTests`, `TeacherClassServiceTests`, `TeacherScheduleT02Tests`). Targeted SQL integration: **5/5 PASS** with `--no-build`; an earlier build attempt could not compile while the live API held output assemblies, so the running API was not stopped. Invalid status rejection/no-write and allowed statuses are covered by the service tests.
- No schema changes. The only P04 worktree source change is the extended Playwright ownership/no-write assertion; existing UI fixes and tests are already in prior commits. No Dev/production writes.
- P04 is ready to close for its approved acceptance scope based on this browser, SQL read-back and regression evidence. Proceeding to P05 is explicitly owner-authorized.

## P04 isolated-runtime regression refresh (2026-12-13)

- Updated the Playwright harness to use the first generated Saturday session date, wait for list refresh before filtering, and verify LATE through the actual save response and persisted UI state after reopening the modal.
- Browser suite: **9/9 PASS** using `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5181/ZhongWenHub/`; global preflight verified `Testing` + `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143` before writes. Coverage includes create/edit, enrollment/duplicate handling, schedule, attendance create/edit/reopen, archive rules, Teacher B ownership denial and Student/outsider access.
- Removed the stale test assumption that this login fixture persists auth across a hard reload; student class detail and schedule are still opened in an authenticated browser session, with separate outsider denial and own-class API authorization checks.
- This refresh supersedes prior P04 run references to `ZhongWenHub_Test` for the current browser execution. No application code, schema or Dev/production data changed.

## Canonical course membership guard — 2026-12-15

- Found that direct teacher class-member additions could activate a student in a paid course cohort without a package enrollment or payment. Direct removal could also erase the cohort membership while leaving the enrollment and payment history intact.
- Class-member add/remove now reject course-linked cohorts after ownership validation. The course enrollment/payment flow remains responsible for membership. Standalone legacy classes retain their existing behavior.
- Input/output regression: a teacher attempts to add an outsider or remove an existing member of a paid linked cohort. Both operations reject, the existing member remains active, and no enrollment is created. Another teacher is denied by ownership checks.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/role-membership --filter "FullyQualifiedName~TeacherClassServiceTests" --verbosity quiet` passed **28/28** using in-memory fixtures. No shared database writes or payment calls were made.
