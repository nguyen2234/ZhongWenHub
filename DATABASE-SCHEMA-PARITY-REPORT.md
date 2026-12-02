# DATABASE-SCHEMA-PARITY-REPORT

- **Generated At**: 2026-11-27T19:10:00+07:00
- **Source Server**: `.\SQLEXPRESS`
- **Reference Database**: `ZhongWenHub_Dev` (28 EF Core migrations, Zero-Write)
- **Clean Bootstrapped Database**: `ZhongWenHub_Clean_ac2c1df8dd9a4a568c99d1833af72719` (bootstrapped via `scripts/db/bootstrap-clean-db.ps1` + `dotnet ef dbcontext script` + 28 `__EFMigrationsHistory` rows)

## 1. Schema Parity Check (`INFORMATION_SCHEMA`)

| Metric | `ZhongWenHub_Dev` | `ZhongWenHub_Clean_ac2c1df8dd9a4a568c99d1833af72719` | Result |
|---|---:|---:|---|
| Base Tables (`TABLE_TYPE = 'BASE TABLE'`) | 66 | 65 | PASS (only `sysdiagrams` SSMS table in Dev) |
| Missing Application Tables in Clean DB | 0 | — | PASS |
| Missing Application Columns in Clean DB | 0 | — | PASS |
| Extra Columns in Clean DB | — | 0 | PASS |

### Diff Details
- `MISSING_IN_CLEAN`: Only 5 columns of `dbo.sysdiagrams` (`definition`, `diagram_id`, `name`, `principal_id`, `version`), which is an SSMS metadata table and not an application/EF Core entity.
- `EXTRA_IN_CLEAN`: `0 rows`.

## 2. Clean DB Integration Test Baseline

- Command: `scripts/db/bootstrap-clean-db.ps1` -> `ZhongWenHub_Clean_ac2c1df8dd9a4a568c99d1833af72719` -> `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj`
- Result on bare `DbInitializer.SeedAsync` (9 sample HSK1 words): **82/117 PASS, 35 FAIL**.
- Root Causes of 35 Failures on bare clean DB:
  1. **Curriculum Dataset Volume Expectations** (`VocabularyDeduplicationIntegrationTests`, `VocabularyExcelImportIntegrationTests`, `Hsk30DataAndSecurityIntegrationTests`, `LearningIntegrationTests`): Expect full HSK 1–6 curriculum seed (150 HSK1 words, 1,940 Hanzi, legacy `les-3`), whereas `DbInitializer.SeedAsync` seeds 9 minimal HSK1 sample words.
  2. **Database Name Assertion**: `LessonReleaseGateIntegrationTests.DatabaseEnvironment_Endpoint_ReturnsValidDatabaseInfo` asserts `"Test"` in the DB name (`ZhongWenHub_Test`).
  3. **Fixture User Credentials**: Several tests use `teacher@gmail.com` / `support@gmail.com` / `content@gmail.com` or `admin@gmail.com` (`"admin"`) which require matching fixture credentials in `CustomWebApplicationFactory`.
- Note: `ZhongWenHub_Test` (28 migrations, full HSK dataset) is the designated full-dataset integration test database; `ZhongWenHub_Clean_{GUID}` proves 100% schema parity and clean bootstrap from empty DB.
