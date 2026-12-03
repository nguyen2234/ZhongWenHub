# FINAL RELEASE READINESS — ZHONGWENHUB FULL CONSOLIDATION

- **Target Integration Branch:** `integration/final-release`
- **Final Destination (Approved for Merge with Documented Limitations):** `main`
- **Workspace:** `D:\ZhongWenHub`
- **Approved Release Baseline SHA:** `da0d811296ec0e1463bc470b477545f8e9f02ca9`
- **Generated / Updated:** 2026-12-03

---

## 1. Source Branches & Backups Integrated

### Safety Backups Created Prior to Consolidation
- `backup/pre-final-release-main`: `7d19c65abf7c8eb89a47710d96979d55c2a70b4b` (matches `origin/main`)
- `backup/pre-final-release-cm-be`: `1b99faeae2f198946aef49e2619db7079d35eecd` (matches `feature/content-manager-backend-v2`)

### Integrated Source Branches & Exact Verified SHAs
| Branch | Commit SHA | Status in `integration/final-release` |
| --- | --- | --- |
| `origin/main` | `7d19c65abf7c8eb89a47710d96979d55c2a70b4b` | Base ancestor (`ancestor_of_HEAD=True`) |
| `origin/integration/zhongwenhub-consolidated` | `7dea6b77dc299218a0c7ea157ec7da51478e10f8` | Integrated (`ancestor_of_HEAD=True`) |
| `origin/feature/simple-auth-rbac` | `ecad74054576c104f5475272259273ba5f36e500` | Integrated (`ancestor_of_HEAD=True`) |
| `origin/feature/teacher-backend-v2` | `691d9293a7a9c525647ec37633190b831560a5c9` | Integrated (`ancestor_of_HEAD=True`) |
| `origin/redesign/cloud-student-v2` | `98870d6d306b9640bbc8c8cffad9b5503d3cd771` | Integrated (`ancestor_of_HEAD=True`) |
| `origin/integration/student-fullstack-completion` | `4a6ad8261ce658ff26340c09c76e1055039faaed` | Integrated (`ancestor_of_HEAD=True`) |
| `origin/fix/cloud-student-brand-consistency` | `c5b8d81754117140268fa578db049deda897af23` + `3327954d049218107f0489d03fbb3332c31747ea` | Merged `c5b8d81`; synced latest learning-path token cleanup commit `3327954` into `Fontend/src/features/learning-path/components/HskCurriculumView.css` & `learning-path-studio.css` |
| `origin/redesign/cloud-teacher-v2` | `f6e19ed86e88c6b2d5560f9f039ea2d42e871902` | Merged (`ancestor_of_HEAD=True`) |
| `origin/redesign/cloud-content-manager-v2` | `87b8f8887d8c30432b744d587501d98c6a054a24` | Merged (`ancestor_of_HEAD=True`) |
| `origin/codex/cloud-admin-content-manager-fixes` | `4cee880e18ceeaa77470b09cc900a0ac7015103e` | Integrated (`ancestor_of_HEAD=True`) |
| `feature/content-manager-backend-v2` (`origin/feature/content-manager-backend-v2`) | `1b99faeae2f198946aef49e2619db7079d35eecd` | Merged (`ancestor_of_HEAD=True`) + preserved untracked `Backend/tests/ZhongWenHub.IntegrationTests/TeacherBackendV2SqlServerQaTests.cs` |
| `origin/redesign/cloud-auth-v2` | `368d655e2111c2c6152702f5145a989194c4fa74` | Evaluated — superseded by newer burgundy-tokenized auth implementation from `fix/cloud-student-brand-consistency` (`22/22` auth-ui pass) |

---

## 2. Key P0 / P1 / Mandatory P2 Findings Resolved

### Backend & Concurrency
1. **HSK Mock Exam UTC Serialization P0 (`Backend/src/Business/Exams/ExamService.cs`):** SQL Server `datetime2` read back with `DateTimeKind.Unspecified`, serializing `StartedAt`, `ExpiresAt`, `ServerNow`, and `SubmittedAt` without trailing `Z` and triggering premature `"Hết giờ làm bài"` auto-submit in browser timezones ahead of UTC. Added `EnsureUtc(...)` across start/active/autosave/submit/detail/list mappings.
2. **`ContentService.GetQualityMetricsAsync` SQL Translation P0 (`Backend/src/Business/Content/ContentService.cs`):** Replaced untranslatable `EF.Functions.DateDiffHour` wrapped in `Math.Max(0, ...)` inside `AverageAsync` (which threw HTTP 500 on SQL Server whenever resolved tickets escalated to `CONTENT_MANAGER` existed) with a unified timestamp projection `(CreatedAt, ResolvedAt)` returning identical results on SQL Server and InMemory.
3. **Learner Profile Initialization & Check-In Locking P1 (`Backend/src/Business/Learning/LearningService.cs`):** Guarded duplicate `StudentLessonProgress` insertion in `GetOrCreateProfileAsync` against SQL 2601 unique index violations and separated `ProfileInitLocks` from `CheckInLocks` so `CheckInTodayAsync` cannot self-deadlock under concurrent requests.
4. **SQL Server Execution Strategy & Serializable Transactions (`AdminUserService.cs`, `ContentService.cs`, `ContentExcelService.cs`, `LearningVideoService.cs`, `DiagnosticAssessmentService.cs`, `TeacherCalendarService.cs`, `TeacherClassService.cs`):** Wrapped manual transactions in `CreateExecutionStrategy().ExecuteAsync(...)`, enforced serializable retry transactions on user role/status/lock/password mutations, and added retry handling for SQL deadlock `1205` in `TeacherClassService.GenerateOfficialScheduleAsync`.
5. **Diagnostic Sampling Balance (`DiagnosticAssessmentService.cs`):** Ensured at least one reading/listening prompt per 12-question diagnostic session.

### Frontend, Design System & E2E
1. **Unified Light & Friendly Burgundy Brand Tokens (`Fontend/src/design-system/tokens.css` & 30+ CSS/TSX files):** Synchronized global `--primary: #641C2B`, `--primary-dark: #48121E`, `--brand-secondary: #863447`, `--primary-light: #F7EDF0`, `--background: #FAF9F7`, `--surface: #FFFFFF`, `--foreground: #292527`, `--muted: #777176`, `--border: #E8E2E4`, and `--student-*` scoped tokens across Admin, Content Manager, Teacher, Student, Auth, Modals, Drawers, Focus Player, and `HskCurriculumView.css` / `learning-path-studio.css` (including upstream `3327954`). Zero functional `#E60012` brand red remains outside explicit semantic alert/brand-guard checks.
2. **Real Backend Student Results (`Fontend/src/features/results/pages/LearningResultsPage.tsx`):** Removed hardcoded `MOCK_RESULTS` fallback and wired real homework (`studentHomeworkService.getMyAssignments()`) + mock exam attempt history (`mockExamReadService.getMyAttempts()`).
3. **Homework Start StrictMode Idempotency (`Fontend/src/management/teacher/services/assignment.service.ts`):** Coalesced concurrent `startAssignment` in-flight calls via `runnerStartInFlight` so React StrictMode does not fire duplicate `POST /student/homework/{id}/start`.
4. **Defensive UTC Timestamp Parsing (`Fontend/src/features/mock-exams/pages/MockExamsPage.tsx`, `Fontend/src/features/homework/hooks/useAssignmentTimer.ts`):** Normalized naive ISO timestamps from API responses to UTC before `Date.parse()`.
5. **Admin Teaching Packages Approval Workflow (`Fontend/src/management/admin/pages/operations/AdminTeachingPackagesView.tsx`):** Added `PENDING_APPROVAL` / `APPROVED` / `REJECTED` KPI filters and `Phê duyệt` (`POST /approve`) + `Từ chối` (`POST /reject`) moderation UI matching Backend endpoints.
6. **Comprehensive Real-Backend E2E Suite (`Fontend/e2e/final-release-full-e2e.spec.ts`):** Added 5 full-stack tests covering Auth lifecycle, 1440/768/390 responsive & Burgundy token checks across Auth + all 4 roles, CM curriculum publish -> Student focus route, Teacher Package -> Admin approval -> Student enroll -> Assignment autosave/submit -> Teacher grade/publish -> `/results` & notifications, and HSK Mock Exam start -> autosave -> reload resume -> submit -> grading -> history + AI Tutor fail-closed verification.

---

## 3. Database Consolidation & EF Migration Validation

- **Total Migrations:** 38 (`20261103143751_InitialSqlServerCreate` through `20261203043845_AddHomeworkDraftAndUniqueInProgress`).
- **Pending Model Changes Check:** `dotnet ef migrations has-pending-model-changes --no-build` -> **`No changes have been made to the model since the last migration.`**
- **Clean Apply Verification:** Recreated `ZhongWenHub_Test` from empty state and applied all 38 migrations via `dotnet ef database update` -> **exit 0 (`Done.`)**.
- **Rollback & Re-Apply Verification:** On disposable `ZhongWenHub_Clean_99990000111122223333444455556666`, rolled back the 7 newest migrations (`20261202120643_T01PreserveTeacherClassHistory` through `20261203043845_AddHomeworkDraftAndUniqueInProgress`) back to `20261202090000_AddRefreshTokenIsPersistent`, then re-applied all 7 cleanly to `Done.` before dropping the disposable database.
- **Dev/Production Safety:** Zero writes performed on `ZhongWenHub_Dev` or Production.

---

## 4. Observed Verification Results (Post-Final-Edit)

### Backend
- `dotnet build Backend/ZhongWenHub.sln --no-restore`: **Build succeeded** (`0 Error(s)`, `10 Warning(s)` pre-existing).
- `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-build --blame-hang-timeout 30s`: **514 passed, 0 failed, 0 skipped** (14 s).
- `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --no-build` with disposable `TEST_SQLSERVER_CONNECTION_STRING` (`ZhongWenHub_Clean_*`) + `ZHONGWENHUB_TEST_SQLSERVER_CS` (`ZhongWenHub_Test`) and non-corpus filter (including all 19 `SqlServerFact` tests and all 10 `LearningIntegrationTests`): **117 passed, 0 failed, 0 skipped** (49 s).

### Frontend
- `bun install --frozen-lockfile`: **exit 0** (`Checked 35 installs across 79 packages`).
- `bun run lint` (`oxlint`): **0 errors**, `152 warnings` (pre-existing across 717 files).
- `bun run build` (`tsc -b && vite build`): **PASS** (exit 0).
- `bun test src/tests`: **597 passed, 0 failed** across 83 files (`5027 expect()` calls).

### Playwright Chromium E2E
- `bunx playwright test --config=playwright.auth-ui.config.ts` (`desktop-chromium` 1440x960 + `mobile-chromium-390` 390x844): **22 passed, 0 failed** (54.5s).
- Real ASP.NET Core API (`ASPNETCORE_ENVIRONMENT=Testing`, `RateLimiting__LoginPermitLimit=200` for loopback runner) + SQL Server (`ZhongWenHub_Test`):
  - `desktop-1440` (`--workers=1`): **29 passed, 0 failed** (3.4m):
    - `admin-remediation.spec.ts` (7 passed)
    - `ds01-student-theme.spec.ts` (1 passed)
    - `final-release-full-e2e.spec.ts` (5 passed)
    - `s11-student-homework.spec.ts` (3 passed)
    - `s12-student-progress.spec.ts` (2 passed)
    - `st-qa-01-real-backend.spec.ts` (3 passed)
    - `teacher-workspace-acceptance.spec.ts` (8 passed)
  - `mobile-390` (`--workers=1`): **6 passed, 0 failed** (14.6s):
    - `ds01-student-theme.spec.ts` (1 passed)
    - `s11-student-homework.spec.ts` (3 passed)
    - `s12-student-progress.spec.ts` (2 passed)

---

## 5. Known Limitations & Remaining Release Prerequisites

1. **15 Legacy Full-Corpus Integration Tests Excluded on Fresh DB Seed:** `QuestionBankIntegrationTests` (4 tests), `Hsk30DataAndSecurityIntegrationTests` (6 tests), `VocabularyExcelImportIntegrationTests.ExcelImport_PreviewAndCommit_EnforcesRulesAndDedup` (1 test), and 4 read tests in `VocabularyDeduplicationIntegrationTests` (`GetVocabularies_Hsk1_BaAppearsOnceWithLessonInfo`, `GetVocabularies_DistinctSenseHomographs_PreservedSeparately`, `GetVocabularies_MultiLessonWords_AppearOnceAndInEachLinkedLesson`, `Pagination_Hsk1_TotalItemsMatchesUniqueIdsAcrossPages`) require the full external HSK 3.0 / 1940-Hanzi / 5000-QuestionBank dataset rather than `DbInitializer.SeedAsync`. Their assertions were preserved intact and not weakened.
2. **External Secrets Not Configured in `Testing` Environment:** `PasswordReset:MailHost` (SMTP) and `Gemini:ApiKey` are intentionally absent in `Testing`. Forgot-password and AI Tutor calls fail closed cleanly with `503 Service Unavailable` / guidance alerts as designed; configure real SMTP and Gemini credentials in Production secrets/Key Vault prior to deployment.
3. **Final Merge Gate:** Merging `integration/final-release` into `main` was reviewed independently by Codex Cloud with verdict `MERGE READY WITH DOCUMENTED LIMITATIONS` (`PRODUCTION DEPLOYMENT READY: NO`) on approved baseline `da0d811296ec0e1463bc470b477545f8e9f02ca9`.

---

## 6. Codex Cloud Final Independent Review Record

- **Verdict:** `MERGE READY WITH DOCUMENTED LIMITATIONS`
- **Production Deployment Ready:** `NO`
- **Recorded Limitations & Controls Before Production:**
  1. **15 full-corpus HSK integration tests chưa chạy** trên DB khởi tạo sạch (phụ thuộc dataset HSK 3.0 / 1940 Hanzi / 5000 Question Bank ngoài `DbInitializer.SeedAsync`).
  2. **SMTP chưa được cấu hình** (`PasswordReset:MailHost` vắng trong môi trường kiểm thử; forgot-password fail-closed `503 Service Unavailable`).
  3. **Gemini API key chưa được cấu hình** (`Gemini:ApiKey` vắng trong môi trường kiểm thử; AI Tutor fail-closed `503` theo thiết kế).
  4. **AI Mock provider phải được kiểm soát trước Production** — đảm bảo không bật hoặc rò rỉ mock/stub AI provider trong cấu hình Production.
  5. **Migration RF03 rollback (`20261203033108_RF03CourseHardDeleteRestrictAndAtomicity` `Down()`)** có thể khôi phục cascade delete khi rollback xuống bản cũ — chỉ rollback trên môi trường kiểm thử có kiểm soát, không tự động rollback trên Dev/Production.
  6. **Frontend Unit Tests:** 597 tests PASS (83 files; local ghi nhận 5027 expect calls, Codex Cloud ghi nhận 5025 expect calls).
  7. **Production deployment chưa sẵn sàng** cho tới khi hoàn tất cấu hình secrets (SMTP, Gemini API key), kiểm soát AI provider và chạy kiểm thử tích hợp/corpus đầy đủ trên môi trường staging chuẩn.
