# Content Manager Backend V2 — Final Fix Report (RF07–RF10)

- **Branch:** `feature/content-manager-backend-v2`
- **Baseline:** `871fce4`
- **RF07 Commit:** `dd81baf`
- **RF08 Commit:** `20f80f9`
- **Frontend Ref Checked (read-only):** `origin/redesign/cloud-content-manager-v2` at `87b8f8887d8c30432b744d587501d98c6a054a24`

## 1. RF07 — Duplicate Migration Preflight (`dd81baf`)

- **Root Cause:** `20261203032701_RF02ExcelImportIntegrityAndPreviewStore.cs` dropped `idx_units_course_number` / `idx_lessons_course_number` and created unique indexes on `units(CourseId, UnitNumber)` and `lessons(CourseId, LessonNumber)` without an inline duplicate-key preflight check. Legacy databases with duplicate keys would fail mid-migration after dropping the original indexes.
- **Implementation:**
  - Added an inline T-SQL preflight check at the start of `20261203032701_RF02ExcelImportIntegrityAndPreviewStore.Up()` (before `DropIndex`) that checks `units(CourseId, UnitNumber)` and `lessons(CourseId, LessonNumber)` for `COUNT(*) > 1`. If any duplicates exist, it raises `THROW 50001, @msg, 1` with conflicting `CourseId`, `UnitNumber`/`LessonNumber`, and record `Id`s, aborting the migration safely with zero data deletion, merge, or renumbering, and preserving existing indexes.
  - Because `Program.cs`, `DbInitializer.cs`, `dotnet ef database update`, and `apply-migrations-with-preflight.ps1` all execute `Up()`, the preflight guard cannot be bypassed.
  - Added `Backend/scripts/preflight-rf02-duplicates.sql` (read-only diagnostic query) and `Backend/scripts/apply-migrations-with-preflight.ps1` (mandatory preflight wrapper).
- **Regression Tests:** `Backend/tests/ZhongWenHub.IntegrationTests/MigrationPreflightSqlServerTests.cs` (**3/3 PASS** on ephemeral SQL Server DBs):
  - `RF07_UpgradeFromPreRf02WithValidData_SucceedsAndCreatesUniqueIndexes`
  - `RF07_UpgradeFromPreRf02WithDuplicateUnitsAndLessons_IsBlockedSafelyWithoutDataLoss` (verifies `SqlException` 50001, conflicting IDs in message, zero data loss, original non-unique indexes intact, and successful upgrade after explicit remediation)
  - `RF07_PostRf02Database_RemainsCompatibleWithMigrateAndPreflightScript`

## 2. RF08 — `TokenLocks` Memory Growth (`20f80f9`)

- **Root Cause:** `ContentExcelService` held `private static readonly ConcurrentDictionary<string, SemaphoreSlim> TokenLocks` without eviction or disposal, causing unbounded static memory growth for every distinct `PreviewToken` (including invalid/arbitrary tokens) and providing no cross-instance coordination.
- **Implementation (`Backend/src/Business/Content/Excel/ContentExcelService.cs`):**
  - Removed `ConcurrentDictionary<string, SemaphoreSlim> TokenLocks` completely.
  - **Relational DB (`IsRelational()`):** Replaced in-memory locking with an atomic DB claim via `ExecuteUpdateAsync` (`ConsumedAtUtc = now` where `Token == dto.PreviewToken && ConsumedAtUtc == null && ExpiresAtUtc >= now && ActorUserId == actorUserId && Module == mod`) inside `BeginTransactionAsync(IsolationLevel.ReadCommitted)`. SQL Server holds an exclusive row lock on the `excel_import_previews` row until commit/rollback, serializing concurrent confirmations of the same token across all Backend instances while allowing different tokens to proceed without `Serializable` RangeS-S deadlocks. Rollback automatically restores `ConsumedAtUtc` to `NULL` for valid retries.
  - **Non-Relational DB (`!IsRelational()`, InMemory unit tests):** Replaced unbounded dictionary with a fixed-size O(1) array of 64 `SemaphoreSlim` stripes (`InMemoryTokenStripes`) indexed by `StringComparer.Ordinal.GetHashCode(token) % 64`, avoiding any per-token allocation or `Dispose`/`TryRemove` race conditions.
- **Regression Tests:**
  - `ContentExcelImportIntegrityTests.cs`: `RF08_NoUnboundedTokenLockDictionary_AndManyInvalidTokensDoNotGrowResources`, `RF08_ManyCompletedValidTokens_ReleaseAllResourcesAndBlockReplay`, `RF08_ConcurrentConfirmDifferentTokens_SucceedsIndependently`.
  - `ContentManagerSqlServerTests.cs`: `RF08_ConcurrentConfirmDifferentTokens_OnSqlServer_BothSucceed`, `RF08_InvalidAndExpiredTokens_OnSqlServer_RejectedWithoutSideEffects`, plus existing `RF05_ConcurrentImportConfirm_SameToken_AllowsOnlyOneSuccess`, `RF05_ConcurrentImportConfirm_TwoTokensSameBusinessKey_DoesNotDuplicate`, and `RF05_ImportTransactionRollback_PreservesTokenAndLeavesNoPartialRows`.

## 3. RF09 — Regression Summary

- **Build (`dotnet build Backend/ZhongWenHub.sln --no-restore`):** PASS (0 errors).
- **Unit Tests (`Category!=Integration`):** **481/481 PASS** (478 existing + 3 new RF08 unit tests). Note: running `ZhongWenHub.UnitTests.csproj` unfiltered runs 510 tests (503 PASS, 7 FAIL in `AIPhase4SqlServerIntegrationTests` which has `[Trait("Category", "Integration")]` and requires seeded HSK 2 published courses on `ZhongWenHub_Test`).
- **Content Manager & Preflight SQL Server Integration Tests:** **11/11 PASS** (`ContentManagerSqlServerTests` 8/8 PASS + `MigrationPreflightSqlServerTests` 3/3 PASS) on `ZhongWenHub_Test` / `.\SQLEXPRESS`.
- **Migrations:** `dotnet ef migrations list` (36/36 discovered) and `apply-migrations-with-preflight.ps1` **PASS** on `ZhongWenHub_Test`.
- **API Contract Changes:** None. All DTOs, endpoints, status codes, and N01–N06 business rules remain unchanged.
