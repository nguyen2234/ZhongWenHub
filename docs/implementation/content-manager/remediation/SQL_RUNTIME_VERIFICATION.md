# SQL RUNTIME VERIFICATION

- **Status:** **PASS (6 / 6)** on isolated `ZhongWenHub_Test` (`DESKTOP-CFII6FK\SQLEXPRESS`).
- **Safety Policy:** `ZhongWenHub_Dev` and Production were **never** targeted, migrated, seeded, or written to.
- **Fail-Closed Guard:** `ContentManagerSqlServerTests.CreateSqlServerContext()` parses `SqlConnectionStringBuilder.InitialCatalog` and throws `InvalidOperationException` unless the target database is `ZhongWenHub_Test`.

## Implemented SQL Server Integration Tests

File: `Backend/tests/ZhongWenHub.IntegrationTests/ContentManagerSqlServerTests.cs` (6 `[SqlServerFact]` tests):

1. `RF05_UniqueConstraints_AreEnforcedOnSqlServer` — verifies `idx_lessons_course_number` and `idx_units_course_number` unique constraints reject duplicates with `DbUpdateException`.
2. `RF05_ConcurrentImportConfirm_SameToken_OnlyOneSucceedsOnSqlServer` — two independent SQL Server contexts concurrently confirming the same `PreviewToken`.
3. `RF05_ConcurrentImportConfirm_TwoTokensSameBusinessKey_DoesNotDuplicate` — two independent SQL Server contexts concurrently confirming separate tokens with the same business key.
4. `RF05_ImportTransactionRollback_PreservesTokenAndLeavesNoPartialRows` — late failure rolls back transaction and leaves `ConsumedAtUtc == null`.
5. `RF05_CourseHardDeleteConcurrency_AndRestrictFk_ProtectTeacherAndStudentData` — verifies `DeleteBehavior.Restrict` blocks direct parent delete and concurrent `TeachingPackage` creation vs `DeleteCourseAsync` never loses course/lesson data.
6. `RF05_ArchiveCourse_PreservesClassSnapshotAndStudentProgressOnSqlServer` — verifies `ArchiveCourseAsync` preserves `TeachingClass.CurriculumSnapshotJson` and `StudentLessonProgress`.

## Setup & Execution Instructions for `ZhongWenHub_Test`

```powershell
# 1. Provision isolated SQL Server database 'ZhongWenHub_Test' with a test-only login.
# 2. Set environment variable (never commit connection strings with passwords):
$env:ZHONGWENHUB_TEST_SQLSERVER_CS = "Server=localhost;Database=ZhongWenHub_Test;User Id=zhongwen_test;Password=<TEST_PASSWORD>;TrustServerCertificate=True;"

# 3. Apply EF Core migrations to ZhongWenHub_Test:
$env:DOTNET_ROOT = "C:\Program Files\dotnet"
dotnet ef database update --project Backend/src/Data/ZhongWenHub.Data.csproj --startup-project Backend/src/Api/ZhongWenHub.Api.csproj --connection "$env:ZHONGWENHUB_TEST_SQLSERVER_CS"

# 4. Run Content Manager SQL Server integration tests:
dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --no-restore --filter "FullyQualifiedName~ContentManagerSqlServerTests" --logger "console;verbosity=normal"
```

## Current Execution Output (`ZhongWenHub_Test`)

- Migrations applied: `20261203032701_RF02ExcelImportIntegrityAndPreviewStore`, `20261203033108_RF03CourseHardDeleteRestrictAndAtomicity` (exit code 0).
- Command: `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --filter "FullyQualifiedName~ContentManagerSqlServerTests" --logger "console;verbosity=normal"`
- Result: **6 passed, 0 failed, 0 skipped** (11.4 s).
