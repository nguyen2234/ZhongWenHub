# CONTENT MANAGER POST-REVIEW REMEDIATION REPORT

- **Branch:** `feature/content-manager-backend-v2`
- **Backend Baseline:** `fb4ad0b920fe138a746eb3641e87c4959605a14e`
- **Independent Review Commit:** `994a4f2`
- **Remediation Commits:** `c9e8b1e` (RF01), `475ae4e` (RF02), `c8b2720` (RF03), `f8f5e00` (RF04), `b39497d` (RF05)
- **Scope:** Backend (.NET 10, EF Core, SQL Server migrations), automated tests, technical documentation. `Fontend/` untouched.

---

## 1. Executive Summary

All **8 findings** (3 P1, 5 P2) identified in Codex Local's Independent Backend Review (`994a4f2`) have been remediated at the source-code, database-schema/migration, and unit-test levels, and SQL Server integration tests have been written for `ZhongWenHub_Test`.

- **Build (`dotnet build Backend/ZhongWenHub.sln --no-restore`):** PASS (0 errors, 10 pre-existing warnings).
- **Unit Tests (`ZhongWenHub.UnitTests.csproj`):** PASS — **507 / 507** passed, 0 failed, 0 skipped (baseline 468 + 39 new remediation tests).
- **SQL Server Integration (`ContentManagerSqlServerTests`):** **PASS — 6 / 6 passed**, 0 failed, 0 skipped on isolated `ZhongWenHub_Test` (`20261203032701_RF02ExcelImportIntegrityAndPreviewStore` and `20261203033108_RF03CourseHardDeleteRestrictAndAtomicity` applied cleanly; `ZhongWenHub_Dev` and Production untouched per Zero-Write policy).

---

## 2. Business Rules Alignment (N01–N06)

| Rule | Status | Remediation Impact |
|---|---|---|
| **N01 — Role Separation** | Intact | `PolicyConstants.ContentManagementAccess` (`CONTENT_MANAGER`) preserved on all Content/Excel endpoints. |
| **N02 — Self-Publishing** | Intact | Self-publishing workflow (`DRAFT` -> `PUBLISHED` -> `ARCHIVED`) unchanged. |
| **N03 — No Version History** | Intact | No Content Manager version history added; `TeachingClass.CurriculumSnapshotJson` preserved and verified untouched on lesson import updates. |
| **N04 — Safe Hard-Delete & Archive** | Hardened (`RF03`) | `DeleteCourseAsync` runs in `IsolationLevel.Serializable` transaction; 5 `Course` FKs changed to `DeleteBehavior.Restrict` via migration `RF03CourseHardDeleteRestrictAndAtomicity`; `ArchiveCourseAsync` preserves all class/teacher/student data. |
| **N05 — Real Quality Metrics** | Hardened (`RF04`) | `GetQualityMetricsAsync` validates all filter domains (`400 BadRequest` on invalid inputs) and aggregates via SQL `GroupBy` instead of loading full tables into memory. |
| **N06 — Excel Import/Export** | Hardened (`RF01`, `RF02`, `RF04`) | Pre-parse ZIP/OOXML security inspection before ClosedXML; in-workbook + DB duplicate detection with normalized keys; DB-backed `excel_import_previews` token store; strategy binding & atomic commit; full `question-bank`/`lessons` preview validation; `Search`/`From`/`To`/`ContentType` export filters & multi-module `moderation` export. |

---

## 3. Database Migrations Added

1. `20261203032701_RF02ExcelImportIntegrityAndPreviewStore`
   - Creates `excel_import_previews` table (`Token` unique index, `ExpiresAtUtc` index).
   - Converts `idx_units_course_number` (`units(CourseId, UnitNumber)`) and `idx_lessons_course_number` (`lessons(CourseId, LessonNumber)`) to unique indexes.
2. `20261203033108_RF03CourseHardDeleteRestrictAndAtomicity`
   - Updates `FK_lessons_courses_CourseId`, `FK_units_courses_CourseId`, `FK_teaching_classes_courses_CourseId`, `FK_teaching_packages_courses_CourseId`, and `FK_teacher_curricula_courses_SourceSystemCourseId` to `ReferentialAction.Restrict`.
