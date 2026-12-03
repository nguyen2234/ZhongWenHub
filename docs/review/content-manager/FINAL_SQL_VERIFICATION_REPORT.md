# Content Manager Backend V2 — Final SQL Verification Report

- **Branch:** `feature/content-manager-backend-v2`
- **Baseline Commit Verified:** `e424411d402de1941a6618c884d3b804a3cdd7cb`
- **Target Database:** `ZhongWenHub_Test` (SQL Server Express `.\SQLEXPRESS`, Windows Integrated Auth — zero secrets in Git; `ZhongWenHub_Dev` untouched)

## 1. Environment & Tooling Compatibility
- **.NET SDK:** `10.0.404`
- **EF Core CLI (`dotnet ef`):** `11.0.0` (compatible when `$env:DOTNET_ROOT="C:\Program Files\dotnet"` is set in PowerShell)
- **User Environment Variable Configured:** `ZHONGWENHUB_TEST_SQLSERVER_CS="Server=.\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;"`

## 2. Migration Discovery, Upgrade & Duplicate Data Preflight
- `dotnet ef migrations list` discovered all 36 migrations cleanly, including:
  - `20261203032701_RF02ExcelImportIntegrityAndPreviewStore`
  - `20261203033108_RF03CourseHardDeleteRestrictAndAtomicity`
- `dotnet ef database update` applied all 36 migrations cleanly on `ZhongWenHub_Test`.
- **Preflight Gap Found (P2):** `20261203032701_RF02ExcelImportIntegrityAndPreviewStore.cs` creates unique indexes `idx_units_course_number` on `units(CourseId, UnitNumber)` and `idx_lessons_course_number` on `lessons(CourseId, LessonNumber)` without an inline duplicate preflight check/cleanup in `Up()`. On legacy databases containing duplicate `(CourseId, UnitNumber)` or `(CourseId, LessonNumber)` rows, `Up()` will fail until duplicates are resolved first.

## 3. SQL Server Integration Tests (`ContentManagerSqlServerTests`)
- **Result:** **6/6 PASS** (duration: `11s`) against `ZhongWenHub_Test`.

## 4. Quality Metrics Execution Plan (5,000-row Dataset on `ZhongWenHub_Test`)
- `vocabularies` (`WHERE HskLevel = 1 AND Status = 'PUBLISHED' GROUP BY HskLevel, Status, Missing`):
  - Plan: `Clustered Index Scan(PK_vocabularies)` -> `Compute Scalar` -> `Sort` -> `Stream Aggregate`
  - Stats: `184 logical reads`, `CPU time = 16 ms`, `elapsed time = 3 ms`
- `exercises` (`GROUP BY HskLevel, Status`):
  - Plan: `Index Scan(idx_exercises_hsk_skill_diff_status)` -> `Hash Match(Aggregate)`
  - Stats: `84 logical reads`, `CPU time = 0 ms`, `elapsed time = 6 ms`

## 5. Finding Verification: `TokenLocks` Memory Growth (UNFIXED)
- **Status:** **STILL PRESENT (P2)** — **not** fixed at `e424411`.
- **Evidence:**
  - `Backend/src/Business/Content/Excel/ContentExcelService.cs:20`: `private static readonly ConcurrentDictionary<string, SemaphoreSlim> TokenLocks = new(StringComparer.Ordinal);`
  - `Backend/src/Business/Content/Excel/ContentExcelService.cs:193`: `var tokenLock = TokenLocks.GetOrAdd(dto.PreviewToken, _ => new SemaphoreSlim(1, 1));`
  - `Backend/src/Business/Content/Excel/ContentExcelService.cs:225`: `finally { tokenLock.Release(); }`
- No `TryRemove`, reference counting, or bounded cache eviction exists; every `PreviewToken` (including invalid/arbitrary tokens) remains in static memory for the process lifetime. Per QA instructions, application source was not modified; a separate fix is recommended before release sign-off.

## 6. Reproducible Commands for Codex Local
```powershell
$env:DOTNET_ROOT = "C:\Program Files\dotnet"
$env:ZHONGWENHUB_TEST_SQLSERVER_CS = "Server=.\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;"

# 1. Verify migrations
dotnet ef migrations list --project Backend/src/Data/ZhongWenHub.Data.csproj --startup-project Backend/src/Api/ZhongWenHub.Api.csproj --connection $env:ZHONGWENHUB_TEST_SQLSERVER_CS
dotnet ef database update --project Backend/src/Data/ZhongWenHub.Data.csproj --startup-project Backend/src/Api/ZhongWenHub.Api.csproj --connection $env:ZHONGWENHUB_TEST_SQLSERVER_CS

# 2. Run all 6 Content Manager SQL Server integration tests
dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj --filter "FullyQualifiedName~ContentManagerSqlServerTests"
```
