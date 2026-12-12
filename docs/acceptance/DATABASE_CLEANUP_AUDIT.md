# SQL Server database inventory and cleanup audit

Read-only catalog inspection of local SQL Server `DESKTOP-CFII6FK\SQLEXPRESS`, 2026-12-12 (Asia/Bangkok). No database was altered, migrated, backed up, or dropped. Database size is allocated MDF/LDF space from `sys.master_files`. Active sessions are the catalog snapshot at inspection time. Migration history is `__EFMigrationsHistory` row count; `no table` means absent.

## Inventory

Important row counts are `users / vocabularies / courses / teaching_assignments / video_learning_progress`. Empty counts do not imply the DB is safe to delete.

| Database | Created (SQL local time) | Size MB | Active sessions | Migrations | Tables | Users / vocab / courses / assignments / video progress | Current reference / status |
|---|---:|---:|---:|---:|---:|---:|---|---|
| `ZhongWenHub_Dev`  |  2026-11-03 21:38  |  208  |  0  |  46  |  74 | 45 / 5,688 / 6 / 1 / 0 | `appsettings.json` and Development runtime; permanent, protected |
| `ZhongWenHub_Test`  |  2026-12-03 17:17  |  144  |  4  |  47  |  73 | 205 / 34 / 9 / 23 / 28 | Testing config, integration factory and E2E; permanent, protected; active P05 runtime |
| `ZhongWenHub_FreshTest`  |  2026-11-23 10:29  |  16  |  0  |  26  |  58 | 0 / 0 / 0 / 0 / 0 | Legacy guard/docs references only; proposed cleanup candidate, data review required |
| `ZhongWenHub_Clean_11111111-1111-1111-1111-111111111111`  |  2026-12-11 09:10  |  80  |  0  |  36  |  68 | 23 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_1c178c2f13ac4b5a9147baa62cbe87e9`  |  2026-12-10 22:06  |  80  |  0  |  no table  |  65 | 23 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210_00000000`  |  2026-12-10 17:33  |  208  |  0  |  41  |  72 | 45 / 5,688 / 6 / 1 / 0 | Not referenced by active runtime; HSK data present; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000003`  |  2026-12-10 15:19  |  16  |  0  |  0  |  65 | 1 / 0 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000004`  |  2026-12-10 15:21  |  144  |  0  |  0  |  65 | 21 / 9 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000005`  |  2026-12-10 15:23  |  16  |  0  |  no table  |  0 | 0 / 0 / 0 / 0 / 0 | Not referenced by active runtime; zero application tables, proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000006`  |  2026-12-10 15:23  |  208  |  0  |  29  |  65 | 46 / 9 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000007`  |  2026-12-10 15:52  |  16  |  0  |  0  |  65 | 7 / 0 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000008`  |  2026-12-10 15:52  |  144  |  0  |  0  |  65 | 22 / 9 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000009`  |  2026-12-10 15:54  |  16  |  0  |  0  |  65 | 4 / 0 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000010`  |  2026-12-10 15:54  |  16  |  0  |  0  |  65 | 8 / 150 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000011`  |  2026-12-10 15:55  |  144  |  0  |  0  |  65 | 23 / 150 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_20261210-0000-4000-8000-000000000012`  |  2026-12-10 17:34  |  208  |  0  |  41  |  72 | 51 / 5,532 / 6 / 1 / 0 | Not referenced by active runtime; HSK data present; proposed candidate, data review required |
| `ZhongWenHub_Clean_22cd8d33bb64444391788761f9090712`  |  2026-12-10 22:01  |  80  |  0  |  no table  |  65 | 19 / 9 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_3f62d730787542eabc7e84258644c521`  |  2026-12-10 22:00  |  16  |  0  |  0  |  66 | 8 / 151 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_47d46968-4114-4dc6-836c-1a19d708f9b4`  |  2026-12-11 09:13  |  80  |  0  |  36  |  68 | 23 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_4fd3ab8de0e249ca925c3b78d9f8bc71`  |  2026-12-10 22:04  |  272  |  0  |  43  |  72 | 67 / 5,533 / 6 / 2 / 0 | Not referenced by active runtime; HSK data present; proposed candidate, data review required |
| `ZhongWenHub_Clean_53e17f3f60fa4f1b9af8fc7d390583bb`  |  2026-12-10 21:11  |  16  |  0  |  35  |  68 | 0 / 0 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_67fae12ab6794be7bdbff8260fb74c20`  |  2026-12-10 21:05  |  272  |  0  |  44  |  72 | 52 / 5,532 / 6 / 1 / 0 | Not referenced by active runtime; HSK data present; proposed candidate, data review required |
| `ZhongWenHub_Clean_69ba109ed72746bca17ed7596a2392b8`  |  2026-12-10 22:02  |  80  |  0  |  no table  |  65 | 23 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_77776666555544443333222211110000`  |  2026-12-03 20:36  |  272  |  0  |  38  |  71 | 45 / 5,688 / 6 / 1 / 0 | Not referenced by active runtime; HSK data present; proposed candidate, data review required |
| `ZhongWenHub_Clean_7d43c2612b4e4aacbd658193b93ad063`  |  2026-12-10 23:02  |  80  |  0  |  no table  |  65 | 29 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_87fb2b2a6ad045b2a435020d424a2b2f`  |  2026-12-10 22:06  |  80  |  0  |  no table  |  65 | 23 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_8bba1c8225aa43a297e8ae3d0fc78821`  |  2026-12-10 20:49  |  208  |  0  |  43  |  72 | 52 / 5,689 / 6 / 2 / 0 | Not referenced by active runtime; HSK data present; proposed candidate, data review required |
| `ZhongWenHub_Clean_9f84e02b29e24b7985b5c2aa6ec7a046`  |  2026-12-10 20:43  |  208  |  0  |  0  |  66 | 37 / 150 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_a1f69bd402b3430cb9b409cf4a866ad1`  |  2026-12-10 22:02  |  144  |  0  |  no table  |  65 | 23 / 151 / 6 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |
| `ZhongWenHub_Clean_d12a036f8c244d7ca476061e0b9b9161`  |  2026-12-10 21:58  |  144  |  0  |  0  |  66 | 23 / 150 / 0 / 0 / 0 | Not referenced by active runtime; proposed candidate, data review required |

## Cleanup candidates and safety decision

Proposed owner-review list: `ZhongWenHub_FreshTest` and every `ZhongWenHub_Clean_*` database in the inventory table (27 Clean databases). Approximate allocated space is 3,264 MB total (3,248 MB Clean plus 16 MB FreshTest). This is not an approved or verified deletion list. **None is currently certified safe to remove**: the databases contain application rows, some contain thousands of HSK vocabularies, and no row-level equivalence/archive review has established that their content is redundant or recoverable. Zero active sessions and no current runtime references do not prove data is disposable. Do not drop or reset these databases unless the owner approves a verified list after preservation review.

`ZhongWenHub_Dev`, `ZhongWenHub_Test`, SQL Server system databases, and unrelated databases are outside the candidate list and must remain untouched. `ZhongWenHub_Test` has four active sessions in the snapshot and is the current P05 runtime target.

## Creation sources and root-cause evidence

- `VietQrMigrationSqlServerTests` constructed `ZhongWenHub_Clean_{Guid:N}` per run and used a `finally` block to drop it. Forced termination or process loss before `finally` could strand a database.
- `MigrationPreflightSqlServerTests` generated a distinct `ZhongWenHub_Test_RF07_{Guid}` database per test and dropped it in `finally`; these are not the current `Clean_*` names, but the old flow had no strict temporary-name guard or pre-existence check.
- `CustomWebApplicationFactory` defaulted to `ZhongWenHub_Test`; when configured to a Clean GUID it seeded/migrated and its cleanup used `EnsureDeletedAsync`. Cleanup eligibility was inferred from a name prefix and a missing `TEST_SQLSERVER_CONNECTION_STRING`, not proof that this process created the database.
- Before this change, `scripts/db/bootstrap-clean-db.ps1` created a caller-supplied database when missing and had no teardown. It only explicitly refused `ZhongWenHub_Dev`; its database-name validation was not constrained to controlled temporary names.
- Current app config maps Development/default to `ZhongWenHub_Dev` and Testing to `ZhongWenHub_Test`. `ApplicationDbContextFactory` requires explicit connection, environment, expected server and validates the connected identity with `DatabaseSafetyGuard`. No current runtime configuration references the listed Clean databases or FreshTest.
- The dates and some fixed-looking names (`20261210...`, repeated-digit GUIDs) do not match the current GUID generators. The repository does not establish who created each such database or whether it was a manual/bootstrap/migration run. That exact historical provenance remains unverified.

## Corrections made

- Standard application integration hosts now take `ZHONGWENHUB_TEST_SQLSERVER_CS` first and fail closed unless the catalog is exactly `ZhongWenHub_Test`.
- The factory no longer calls `EnsureDeletedAsync`; a database name alone cannot trigger deletion.
- Runtime Testing safety accepts `ZhongWenHub_Test` and a strict `ZhongWenHub_MigrationVerify_<32 hex>` name, not FreshTest or Clean-prefix databases. Browser E2E preflight requires Test exactly.
- Migration-only SQL tests use the controlled name, require the verified base connection to target Test, check that the generated database does not exist, create it explicitly, and clean up only after this invocation successfully created it. The bootstrap script also requires a controlled GUID name and explicit expected server, refuses existing databases, and drops only a database it created itself in its `finally` block. No normal acceptance test creates one DB per run.
- The existing design-time guard remains active: explicit environment, connection, expected server, and connected database identity are required; Dev migrations still require the existing explicit opt-in.

## Verification results

- Backend unit tests: 547 passed, including 27 `DatabaseSafetyGuardTests`.
- Focused SQL migration integration tests: 4 passed against the configured local SQLEXPRESS Test anchor; the catalog check after execution showed the same 30 app databases and no `ZhongWenHub_MigrationVerify_*` database remaining.
- Frontend: lint passed with existing warnings, production build passed with existing chunk-size/dynamic-import warnings, and 617 tests passed.
- `git diff --check` passed. Dev was never selected as a test target and no Dev write or migration was executed. The pre/post catalog showed Dev online with zero sessions; Test remained online.
- No historical database was deleted, reset, or migrated. No cleanup of the historical candidate list is authorized by this report.
