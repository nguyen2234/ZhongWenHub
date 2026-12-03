# CODEX RE-REVIEW HANDOVER

- **Branch:** `feature/content-manager-backend-v2`
- **Review Baseline:** `994a4f2`
- **Remediation Commits:** `c9e8b1e` (RF01), `475ae4e` (RF02), `c8b2720` (RF03), `f8f5e00` (RF04), `b39497d` (RF05), plus RF06 handover commit.
- **Untracked Protected File:** `Backend/tests/ZhongWenHub.IntegrationTests/TeacherBackendV2SqlServerQaTests.cs` remains untracked and untouched.
- **Frontend (`Fontend/`):** Untouched.

## What Changed Since `994a4f2`

1. **RF01 (`CM-REVIEW-FIX-01`):** Pre-parse `ZipArchive` security inspection in `ExcelWorkbookSecurity` (entry count, per-entry & total actual decompressed bytes, compression ratio, forbidden macro/external-link/embedded parts, external `.rels`, all-sheet dimensions & formula rejection) applied to both `ContentExcelService` and legacy `ContentService.ImportVocabulariesFromExcelAsync`.
2. **RF02 (`CM-REVIEW-FIX-02`, `04`, `05`):** DB-backed `excel_import_previews` store, SHA-256 payload hash, server-side strategy binding, in-workbook + DB normalized duplicate detection, `IsolationLevel.Serializable` confirm transaction, `DbUpdateException` mapping, and migration `RF02ExcelImportIntegrityAndPreviewStore` (unique indexes on `units` & `lessons`).
3. **RF03 (`CM-REVIEW-FIX-03`):** `DeleteCourseAsync` wrapped in `IsolationLevel.Serializable` transaction with `TeachingAssignment` check and explicit draft child removal; migration `RF03CourseHardDeleteRestrictAndAtomicity` changes all 5 `Course` FKs to `Restrict`.
4. **RF04 (`CM-REVIEW-FIX-06`, `07`, `08`):** Complete `question-bank` & `lessons` preview validation; `GetQualityMetricsAsync` filter validation (`400 BadRequest`) & SQL `GroupBy` aggregation; export `Search`/`From`/`To`/`ContentType` support and multi-module `moderation` export.
5. **RF05:** 6 fail-closed `[SqlServerFact]` tests in `ContentManagerSqlServerTests.cs` targeting `ZhongWenHub_Test`.

## API Behavior Notes for Frontend Handover

- `POST /api/v1/content/excel/{module}/confirm`: `DuplicateStrategy` is optional; if supplied and different from the previewed strategy, returns `400 BadRequest`.
- `GET /api/v1/content/quality-metrics`: Invalid `hskLevel` (outside 1–6), `contentType`, `status`, or `from > to` now returns `400 BadRequest`.
- `GET /api/v1/content/excel/{module}/export`: Now honours `search`, `from`, `to`, `contentType`, and `moderation` exports all 6 content types (`COURSE`, `LESSON`, `VOCABULARY`, `GRAMMAR`, `EXERCISE`, `EXAM`).

## Verification Gate for Codex Local

1. Re-review commits `c9e8b1e..HEAD` on `feature/content-manager-backend-v2`.
2. Verify `ZhongWenHub.UnitTests` (507/507 PASS) and `ContentManagerSqlServerTests` (6/6 PASS on `ZhongWenHub_Test`, already executed).
3. Confirm all 8 findings before clearing Frontend handover (`CM08–CM12`).
