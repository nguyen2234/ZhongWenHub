# Codex Final Review Handover — Content Manager RF07–RF10

- **Branch:** `feature/content-manager-backend-v2`
- **Commits:**
  - `dd81baf` — RF07: Mandatory RF02 duplicate-key preflight & SQL Server tests
  - `20f80f9` — RF08: Replace `TokenLocks` with atomic DB token claim & bounded O(1) InMemory stripes
- **Protected File Status:** `Backend/tests/ZhongWenHub.IntegrationTests/TeacherBackendV2SqlServerQaTests.cs` remains untracked and untouched.

## What Changed Since `871fce4`

1. `Backend/src/Data/Persistence/Migrations/20261203032701_RF02ExcelImportIntegrityAndPreviewStore.cs` — inline T-SQL preflight guard at top of `Up()`.
2. `Backend/scripts/preflight-rf02-duplicates.sql` & `Backend/scripts/apply-migrations-with-preflight.ps1` — read-only preflight query and deployment wrapper.
3. `Backend/tests/ZhongWenHub.IntegrationTests/MigrationPreflightSqlServerTests.cs` — 3 ephemeral SQL Server upgrade/preflight tests.
4. `Backend/src/Business/Content/Excel/ContentExcelService.cs` — removed `TokenLocks`; added atomic `ExecuteUpdateAsync` claim under `IsolationLevel.ReadCommitted` for relational DBs and 64-stripe O(1) `InMemoryTokenStripes` for InMemory unit tests.
5. `Backend/tests/ZhongWenHub.UnitTests/ContentExcelImportIntegrityTests.cs` & `Backend/tests/ZhongWenHub.IntegrationTests/ContentManagerSqlServerTests.cs` — RF08 unit & SQL Server regression tests.

## Frontend Integration Readiness (`origin/redesign/cloud-content-manager-v2` @ `87b8f88`)

- **API Contract Impact:** **None.** All Content Manager endpoints, DTOs, and N01–N06 business rules are unchanged.
- **CM08–CM12 Impact:** Ready for integration; Frontend does not need any contract adjustments for RF07 or RF08.
- **Remaining Blockers:** None for Content Manager Backend. (Unrelated test notes: `AIPhase4SqlServerIntegrationTests` in `UnitTests.csproj` requires seeded HSK 2 published courses in `ZhongWenHub_Test`, and `TeacherScheduleT02RelationalTests` requires seeded `ApplicationUser` rows for `FK_teaching_classes_users_TeacherId` on SQL Server.)
