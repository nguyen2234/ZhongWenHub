# CONTENT MANAGER BACKEND V2 — MASTER IMPLEMENTATION PLAN

- **Workspace:** `D:\ZhongWenHub`
- **Branch:** `feature/content-manager-backend-v2` (branched from `feature/teacher-backend-v2` @ `63c8a19`)
- **Scope:** Backend .NET 10, EF Core, SQL Server migrations (if needed), Excel Import/Export (`ClosedXML` 0.105.1), Unit/Integration Tests, API Contracts & Frontend Handover for Codex.
- **Out of Scope:** Frontend edits (`Fontend/` stays untouched).

## Phase Sequence & Dependencies
1. **CM00 (Discovery & Baseline):** Git/workspace verification, existing Excel (`ClosedXML`), QA baseline (`docs/qa/content-manager/`), dependency & test DB check (`ZHONGWENHUB_TEST_SQLSERVER_CS` not set -> relational SQL Server runtime `BLOCKED`, InMemory/SQLite tests active).
2. **CM01 (RBAC & Self-Publishing):** Keep `PolicyConstants.ContentManagementAccess` strictly `CONTENT_MANAGER`. Remove self-review deadlock (`UpdatedByUserId == reviewerUserId`) for Content Manager lessons, exams, vocabularies, grammar. Support `DRAFT` -> `PUBLISHED` -> `ARCHIVED` (plus `PENDING_REVIEW` legacy compatibility).
3. **CM02 (Curriculum Data Integrity):** Add hard-delete guard in `ContentService.DeleteCourseAsync` and `DeleteUnitAsync` (checking `TeachingClasses`, `TeachingPackages`, `TeacherCurricula`, `StudentLessonProgresses`, `PUBLISHED` status). Support safe `ArchiveCourseAsync` / `ARCHIVED` status.
4. **CM03 (Version History Simplification):** Confirm no Backend Version History table/endpoints exist to remove; document deprecation of client-side `ContentAuditHistoryPage` & `restoreVersion` for Codex (`CM10`), while preserving `TeachingClass.CurriculumSnapshotJson` / `CurriculumVersion` / `TeacherCurriculum.Version`.
5. **CM04 (Quality Metrics API):** Implement `GET /api/v1/content/quality-metrics` aggregating real SQL/EF counts (Courses, Lessons, Vocabularies, Grammar, QuestionBank/Exercises, Exams, HSK 1–6 distribution, status breakdown, missing required fields, invalid answer checks, quality pass rate) without `pageSize=100` sampling or hardcoded percentages.
6. **CM05 (Excel Foundation):** Build shared `IExcelWorkbookService` / `ExcelWorkbookHelper` using `ClosedXML 0.105.1` with security guards (extension, `.xlsx` ZIP signature `PK`, size limit, max rows/cols, formula-injection neutralization on export, no external links/macros), Unicode preservation, preview token / confirmation flow (`SKIP` / `UPDATE`), and atomic transaction support.
7. **CM06 (Module Excel Implementation):**
   - `CM06.1`: HSK Vocabulary import/export (harden existing with security + duplicate strategy + preview token).
   - `CM06.2`: Grammar import/export.
   - `CM06.3`: Question Bank import/export (safe objective types only, no binary media).
   - `CM06.4`: Structured Lesson Content import/export (metadata, summary, linked vocab/grammar codes; safe against overwriting active class snapshots).
   - `CM06.5`: Reporting & Management Export (Curriculum, Exams, Content Moderation, Quality Metrics; supports filters & selected IDs, no pagination cap).
8. **CM07 (Regression & Handover):** Full Backend build + unit tests, API contracts (`CONTENT_MANAGER_API_CONTRACT.md`, `EXCEL_IMPORT_EXPORT_API.md`, `QUALITY_METRICS_API.md`), QA regression reports, `FRONTEND_HANDOVER.md`, `CODEX_FRONTEND_PROMPT.md`, commit & push.
