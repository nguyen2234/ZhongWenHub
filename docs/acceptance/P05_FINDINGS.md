# P05 Findings — Teaching, Homework, and Grading

> **Active checkpoint correction (2026-12-13):** The current guarded disposable database for the successful browser run is `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143`. Older references below to `ZhongWenHub_Test` or other run-specific databases are historical only. Follow root `AGENTS.md`; never write to Dev, production, or shared API/database instances.

## Isolated P05 closure work (2026-12-13)

- Follow-up navigation regression: the earlier failure redirected the Student page to Dashboard before the assignment row rendered. Added role/API preconditions and URL/API trace to the browser assertion. A subsequent isolated desktop run completed the continuous published-assignment → submission → grade/publication → result flow: **1/1 PASS (42.8s)**. The transient redirect did not reproduce; keep the route assertion and failure trace for future runs.
- Corrected the browser login assertion to wait for an authenticated response and require a non-empty bearer token; the spec routes API calls through the configured isolated UI proxy and never targets shared API port 5000.
- Added role-separated authorization checks: another Teacher cannot read/grade the submission, and an unenrolled Student cannot see the result. An authenticated duplicate submission returns the existing submission ID without creating another attempt.
- Desktop Chromium Playwright against guarded disposable `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143` (Testing): **5/5 PASS**, including Teacher assignment publication, Student submission, Teacher draft grade then publication, and Student result visibility after reauthentication. SQL read-back confirms the UI-created assignment is PUBLISHED, exactly one associated submission is GRADED and result-published, and the submitted answer/score/feedback match the UI flow.
- Deadline policy is verified by `SubmitHomeworkAsync_RejectsSubmissionAfterDeadlineWithoutPersistingAnswers`: late submission is rejected and leaves status, answers, and SubmittedAt unchanged.
- Regression: Frontend lint PASS (existing warnings only), production build PASS (existing bundle/dynamic-import warnings), frontend tests **617/617 PASS**, Backend unit tests **551/551 PASS**. Runtime browser re-login was required after a full-page reload reached the login route; the test authenticates again and confirms the published result.
- Teacher grading re-publication and grade/statistics aggregation still need explicit acceptance coverage; P05 remains **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED** until those and the remaining acceptance checks are evidenced.

## Isolated runtime update (2026-12-13)

- A disposable SQL Server database `ZhongWenHub_MigrationVerify_941bdc1953d74df89c13aafe20c895b8` was created and migrated through `20261213080000_KH03UnifiedCourseLifecycle` (48 migration-history rows). Dedicated API/UI used Testing and the guarded database; test-only accounts were registered through the API and elevated roles only in this disposable DB.
- Real desktop Chromium UI: isolated-database preflight **PASS**; Teacher creates and reloads lesson draft **PASS**; Teacher creates and reloads assignment draft **PASS** on focused rerun. Initial combined run exposed HSK validation; focused rerun passed, so retain this as intermittent/investigate if reproduced.
- Continuous assignment → Student submission → Teacher grading → Student result is **NOT RUN past precondition**. The current local E2E spec hardcodes API origin `http://127.0.0.1:5000` at line 65 while the isolated API is on `5101`; its isolated Teacher bearer token correctly receives 401 from the shared API. Initial invocation also found the expected disposable test-only class/content prerequisite absent. Fix the test routing and establish prerequisites through verified UI operations before retrying; do not point acceptance at port 5000.
- SQL migration/unit/frontend regression evidence is recorded above and in commits `9505f13`, `1099461`, and `ce6ef9f`. No grade/submission SQL read-back or end-to-end completion is claimed.
- Current verdict: **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED**.

## Cross-scope verification update (2026-12-13)

- Workspace branch: `feature/course-unification`; HEAD before this update: `7bae5d2`. PR #49 remains Draft to `integration/zhongwenhub-consolidated`.
- Frontend required checks: `bun run lint`, `bun run build`, and `bun test src/tests` passed; 617 tests passed. Lint/build emitted existing warnings (lint warnings, large bundle/dynamic-import warnings).
- Backend unit-safe regression: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-build --filter "Category!=Integration"` passed, 517/517. The normal build-and-test invocation could not copy assemblies because the existing API process (PID 16700) held `Backend/src/Api/bin/Debug/net10.0` files. It was not stopped because ownership was unknown.
- Safety: integration-marked SQL tests in this project default to the shared `ZhongWenHub_Test`; none were run. New runtime/migration QA must first use a disposable `ZhongWenHub_MigrationVerify_<32 hex>` database. Historical P05 browser results on `ZhongWenHub_Test` remain historical only and do not satisfy the current isolated-database acceptance gate.
- Disposable SQL migration regression: `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --no-build --filter "FullyQualifiedName~MigrationPreflightSqlServerTests|FullyQualifiedName~VietQrMigrationSqlServerTests"` passed 4/4. Each test provisioned and dropped a unique `ZhongWenHub_MigrationVerify_<32 hex>` database; no application data was written to `ZhongWenHub_Test`.
- Backend unit regression rebuilt into `.tmp/artifacts/backend-assignment` to avoid the running API's locked default output directory: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/backend-assignment --no-restore --filter "Category!=Integration"` passed 520/520. Includes `UpdateAssignmentAsync_DraftReconcilesQuestionAndTargetRowsWithoutLosingIdentity`, covering update-in-place identity for retained question/target rows and adding rows. Existing nullable and ImageSharp license warnings remain non-fatal.
- E2E preflight was tightened to reject shared `ZhongWenHub_Test` and accept only `ZhongWenHub_MigrationVerify_<32 hex>` in Testing for write acceptance. Frontend lint/build and unit tests rerun after the change: lint/build passed with existing warnings; 617/617 tests passed. Runtime browser tests await a disposable DB and isolated API process.
- No new P05 end-to-end acceptance is claimed in this update: the continuous Teacher → Student submission → Teacher grade/publish → Student re-login/results flow and SQL reconciliation remain outstanding. Current status remains **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED**.

## P05 resumed runtime update (2026-12-12)

- Dedicated desktop real-browser spec: **3/3 PASS** against the guarded Test database. The checks cover Test DB preflight, Teacher lesson draft creation and persistence after reload, and assignment draft creation and persistence after reload.
- These passing cases do not yet exercise lesson-to-class/P02-content association, question/class assignment targeting or publication, Student homework submission, Teacher grading/publication, or Student result and reauthentication. No continuous P05 completion claim is made.
- Frontend required regressions: lint completed with pre-existing warnings and no errors; production build PASS; unit tests **617/617 PASS**. Backend unit suite previously verified **547/547 PASS** on this branch.
- Current verdict remains **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED**. Continue the real role-separated workflow and SQL reconciliation; P04 student class navigation remains an open prerequisite/evidence gap.

## Grade republication regression — 2026-12-13

- Extended `Grading_ZH1_ZH3_ZH4_WithholdsDraftFromStudent_PreservesQuestionGrades_AndGuardsPublish`: republishing an already-published grade is idempotent; regrading hides the revised score/feedback from Student until republished; after republication Student sees the revised score/feedback and `PublishedAt` advances.
- Targeted command: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/backend-course-regression --no-restore --filter "FullyQualifiedName~Grading_ZH1_ZH3_ZH4_WithholdsDraftFromStudent_PreservesQuestionGrades_AndGuardsPublish"` — **1/1 PASS**. This is an InMemory unit test, not SQL evidence.
- Combined P05/P04/SYS07 focused regression in the same isolated artifact tree passed **32/32**. Browser workflow remains separately evidenced at **1/1 PASS** in the isolated desktop run recorded above.
- P05 remains **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED** pending remaining criteria including canonical course linkage/history and broader browser/SQL/statistics/notification reconciliation.

**Status:** APPROVED — NEXT PRIORITY / IMPLEMENTATION AND QA IN PROGRESS (2026-12-12)

The owner-authorized directive resumes P04 and approves direct progression into P05 after P04 closure. This is the one REPORT FIRST inventory for P05; remediation and runtime acceptance are now authorized. All runtime writes must remain on the guarded `ZhongWenHub_Test` database.

## Scope and source inventory

| Workflow | Frontend | API / backend | Persistence |
|---|---|---|---|
| Teacher lesson plans | `Fontend/src/management/teacher/pages/TeacherLessonsPage.tsx`, `services/teacher-lesson.service.ts` | `TeacherLessonsController`, `TeacherLessonService`, lesson DTOs | `TeacherLessonPlan`, lesson snapshots, class and content relationships |
| Teacher curricula | `services/teacher-curriculum.service.ts`, class `ClassCurriculumTab.tsx` | curriculum controller/service and DTOs | `TeacherCurriculum`, curriculum lesson relationships |
| Assignments | `TeacherAssignmentsPage.tsx`, `components/assignment-management/*`, `services/assignment.service.ts` | `TeacherAssignmentsController`, `TeacherAssignmentService`, assignment DTOs | `TeachingAssignment`, targets, questions/snapshots |
| Student homework | `features/homework/pages/*`, `services/student-homework.service.ts`, `student-attempt.service.ts` | `StudentHomeworkController`, `StudentHomeworkService` | `StudentAssignmentSubmission`, answer/progress records |
| Grading/results | `TeacherGradingPage.tsx`, student result page and homework service | Teacher assignment grading/submission endpoints and Student result endpoints | submission grade/status, feedback and publication state |

Existing unit coverage includes assignment lifecycle, teacher ownership, student homework, grading, and class archive/ownership rules. Existing frontend unit suites cover Teacher curriculum/assignment targeting and Student homework behavior. No dedicated P05 continuous real browser specification was present during inventory. This is a test/evidence gap, not by itself a source defect.

## Findings to close

1. Execute one browser-driven, role-separated workflow from Teacher lesson/curriculum through assignment draft and publication, enrolled Student submission, Teacher grading and publication, and Student result/re-authentication. Carry real IDs through the workflow and read the persisted rows from SQL.
2. Verify published P02 content/question selection is reused, with class and Teacher ownership. Draft assignments must remain hidden from Students; outsiders must not access the assignment or another Student's attempt.
3. Verify answer draft/submission idempotency, deadline behavior as currently implemented, score validation, unpublished grade concealment, repeated grade publication idempotency, and result/statistics persistence.
4. Inspect and fix any integration defects found by the browser/API/database evidence; do not invent attempt, grading, or approval policy and do not make AI mandatory.

## Required evidence / current disposition

- Database: no migrations are presumed necessary; confirm current `ZhongWenHub_Test` schema supports the existing entities before considering any migration.
- Browser: dedicated P05 Playwright spec required; separate Teacher A, enrolled Student, outsider Student and (if available) Teacher B contexts. No browser result is claimed yet.
- SQL: no fixture result may substitute for browser-created assignment/submission/grade IDs. Verify relationships and publication state using read-only queries after UI completion.
- Current verdict: **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED**. P05 remains the next priority. P06 and VIDEO-ENH work remain deferred and preserved.

## P05 isolated rerun — 2026-12-13

- Fixed fixture setup by registering Teacher B through `/api/v1/auth/register`, then assigning its single Teacher role only inside the guarded disposable database. A mismatched shared `ZhongWenHub_Test` SQL connection was detected and rejected before any write; the exact API DB was then connected through `SQLEXPRESS` and re-verified before fixture role setup.
- Playwright: `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5180 bunx playwright test e2e/p05-teaching-homework-acceptance.spec.ts --project=desktop-1440 --reporter=list` — **5/5 PASS** against `ZhongWenHub_MigrationVerify_fc67b0c2f06042e8b28362c919b8a143` (Testing, guarded). This run includes UI lesson and assignment persistence, Content Manager question precondition, and full Teacher → enrolled Student → Teacher grading/publication → Student re-authenticated result journey.
- SQL read-only reconciliation for the browser-created IDs: assignment `PUBLISHED`; exactly one submission `GRADED`, attempt 1, result published, score 100/100, submitted answer and feedback match the UI. The repeated grade-publish API calls both succeeded while preserving `PublishedAt` and status. `CompletedAssignmentsCount=17` matches the status-derived submission count (17).
- Authorization/regression within the suite: Teacher B cannot read or grade the other Teacher's work; unenrolled Student B cannot view the result; an authenticated duplicate submit returns the existing submission; student cannot see grading feedback before publication. Late submission non-persistence remains covered by the passing Backend unit test recorded above.
- Latest verdict: **P05 runtime journey and repeat-publication checks pass; full phase remains NOT ACCEPTED** pending any remaining Issue #52-specific checks and complete documented acceptance evidence. No shared, Dev, or production DB was written.

## P05 navigation regression follow-up — 2026-12-13

- Fixed a browser-test race in the final student result navigation: the homework list refresh can detach a row during hover. The test now verifies the actual sidebar button, waits for the route-triggered homework API response, and activates the visible result link directly.
- Repeated full desktop Chromium P05 suite after the change: **5/5 PASS (55.3s)** against the verified disposable Testing DB; a focused continuous-workflow run also passed (36.8s).
- SQL read-only reconciliation of the latest browser-generated assignment `420788b7-77df-4b98-97b8-c36deea4480b`: PUBLISHED, exactly one submission `e8801478-629f-4e1c-a13a-80871e95f8a4`, GRADED attempt 1, score 100, feedback present, result published. No submission or grade was pre-seeded.
- P05 remains **IMPLEMENTATION/QA IN PROGRESS — NOT ACCEPTED** until remaining Issue #52 acceptance items (including broader regression/evidence reconciliation) are closed.

## P05 backend regression follow-up — 2026-12-13

- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/backend-assignment --no-restore --filter FullyQualifiedName~StudentHomeworkServiceTests --verbosity quiet` passed **5/5**. Coverage includes deadline rejection without answer persistence, owner/status validation, draft autosave ownership and stale sequence handling, and unpublished result protection.
- The default output path was initially blocked by the running API holding its DLLs; using the existing isolated artifacts output passed without restarting the API. No source changes were needed.
- P05 browser 5/5 + SQL reconciliation and this targeted backend 5/5 satisfy the P05 technical workflows exercised. Remaining Issue #52 criteria are not represented as verified here; issue remains open pending full criterion reconciliation.

## P05 score-bound regression follow-up — 2026-12-13

- Added a focused grade-service theory for custom scores below zero and above `MaxScore`. Both values are clamped to the valid range, update pass/fail from the normalized score, and remain an unpublished `GRADING` draft when `PublishImmediately=false`.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/backend-assignment --no-restore --filter FullyQualifiedName~TeacherWorkspaceUpgradesTests --verbosity quiet` passed **9/9**. The initial assertion exposed the DTO's default `PublishImmediately=true`; the fixture now explicitly requests draft grading and preserves the intended publication assertion.
- This adds score-bound evidence only. P05/Issue #52 remains open for criterion reconciliation and outstanding class-history/notification/cancel/modify cases.

## P05 homework navigation retry — 2026-12-13

- The isolated full workflow once reproduced Student sidebar navigation returning to `/dashboard`; a focused rerun passed the complete Teacher → Student → grading → published result workflow (1/1, 39.1s). It still exercises the real “Bài tập được giao” button and verifies the destination and rendered assignment.
- Added role context and browser/API navigation trace to the failing assertion, so another regression records the route and homework API events. This transient was not repeatable on the subsequent run; no product behavior or assertion was weakened.
- A later targeted rerun reproduced the defect after entering `/homework`: the SPA navigated back to `/dashboard` while the list still showed its loading state; the homework API returned HTTP 200. Root cause remains unconfirmed. Preserve the failure trace and investigate the auth/route transition before claiming navigation stable. P05/Issue #52 remains open.

## Basic homework follow-up — 2026-12-15

- Sửa điều hướng sau đăng nhập để callback chạy ngay, tránh callback trì hoãn chuyển người dùng về dashboard khi đã mở bài tập. Kiểm tra thao tác điều hướng trên giao diện 3/3 lần và `e2e/student-homework-navigation.spec.ts` 1/1 trên API và cơ sở dữ liệu Testing riêng.
- Sửa ánh xạ câu hỏi ngân hàng vào bài tập, tải các trang câu hỏi đã duyệt và hỗ trợ câu đúng/sai có đáp án rõ ràng. Bỏ qua câu có cấu trúc đáp án không được luồng bài tập hỗ trợ. Chấm và hiển thị kết quả đúng/sai dùng cùng bộ xử lý đáp án.
- Sửa xử lý thời điểm bắt đầu UTC của lượt làm bài để bộ đếm không tính sai thời hạn khi SQL trả thời gian thiếu múi giờ. Bổ sung kiểm tra hồi quy cho ngày giờ.
- Tại thời điểm kiểm tra trước bổ sung ngày giờ, `cd Fontend; bun test src/tests/assignment-question-mapping.test.ts src/tests/student-homework-behavior.test.ts src/tests/wallet-fullstack-integration.test.ts` đạt 15/15. Kết quả này chỉ áp dụng cho các kiểm tra tập trung đó. Kết quả thao tác nộp bài và đối chiếu SQL sẽ được ghi riêng sau khi kiểm tra giao diện.
- P05 và Issue #52 vẫn mở. Chưa nghiệm thu toàn bộ tiêu chí của giai đoạn.

## Basic UI submission verification — 2026-12-15

- Reproduced premature submission when a zone-less SQL UTC start time was interpreted as local time. The start response now specifies UTC and the client normalizes older responses before calculating expiry.
- Against a verified isolated Testing database, a teacher selected a bank question and published an assignment. A separate student signed in, selected an answer, confirmed submission and viewed the result. The start response included the UTC zone. Read-only SQL reconciliation showed PUBLISHED, one GRADED attempt and 100/100.
- `cd Fontend; bun test src/tests/homework-dates.test.ts src/tests/assignment-question-mapping.test.ts src/tests/student-homework-behavior.test.ts src/tests/wallet-fullstack-integration.test.ts` passed 18/18. `bunx tsc --noEmit` passed.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/exercise-types --no-restore --filter "FullyQualifiedName~AssignmentAnswerEvaluatorTests|FullyQualifiedName~QuestionValidationHelperTests|FullyQualifiedName~StudentHomeworkServiceTests" --verbosity quiet` passed 20/20.
- `cd Fontend; bunx playwright test e2e/student-homework-navigation.spec.ts --project=desktop-1440 --reporter=list` passed 1/1 with the isolated API origin, Edge channel and synthetic student credentials supplied through environment variables. An initial run lacked the password environment variable and was rerun successfully.
- P05 and Issue #52 remain open for criteria outside this focused check.

## Structured homework follow-up — 2026-12-15

- Added sentence-order and matching bank selection, student-safe presentation, draft restoration and server-side grading. Matching uses opaque, independently ordered IDs. Invalid or incomplete mappings fail closed. Structured inputs are checked against the existing 4,000-character options and 2,000-character answer limits.
- Sentence validation uses whole tokens, including repetitions, with a bounded search. Fixed bank validation to accept the explicit sentence-token field when the prompt has no bracketed tokens.
- Browser check using separate synthetic Content Manager, Teacher and Student accounts on the guarded disposable Testing database passed. Created and approved one question of each type, selected both in a published assignment, restored a saved matching draft after reload, completed both questions, submitted and viewed the result. Read-only SQL confirmed one GRADED attempt at 100/100 for the PUBLISHED assignment.
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --artifacts-path .tmp/artifacts/structured-homework --no-restore --filter "FullyQualifiedName~AssignmentStructuredQuestionsTests|FullyQualifiedName~AssignmentAnswerEvaluatorTests|FullyQualifiedName~QuestionValidationHelperTests" --verbosity quiet` passed 18/18.
- `cd Fontend; bun test src/tests/assignment-question-mapping.test.ts src/tests/student-homework-behavior.test.ts src/tests/homework-dates.test.ts` passed 15/15. `bunx tsc --noEmit` passed.
- The browser check covers the basic successful path and one draft reload. Full P05 acceptance remains open.

## Assignment and grading notification follow-up — 2026-12-15

- The continuous P05 desktop workflow now opens assignment and grade notifications through the Student bell, verifies navigation to `/homework`, and checks persisted read timestamps. A separate Student cannot see or mark the other Student's notifications.
- `cd Fontend; bunx playwright test --config ../.tmp/playwright-edge.config.cjs --project=desktop-1440 --grep 'P05 continuous published assignment' --reporter=list` passed 1/1 on the guarded isolated Testing database using installed Edge. Read-only SQL confirmed both notification read timestamps and links. No external calls were made.
