# Test Coverage Review

## Executed

`dotnet build Backend/ZhongWenHub.sln --no-restore`: PASS (0 warning, 0 error).

`dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore --logger "console;verbosity=minimal"`: PASS, 468 passed / 0 failed / 0 skipped.

## Assessment

The new tests provide useful happy-path coverage for preview/confirm, token user binding/replay, templates and export smoke checks. Course delete/archive and metrics include basic InMemory tests. This supports compilation and basic service behavior only.

`ContentExcelServiceTests.cs` and `ContentManagerCompletionTests.cs` use EF Core InMemory. It cannot prove SQL Server uniqueness, FK deletion, isolation, transaction rollback, or concurrent request behavior.

## Missing mandatory regression coverage

| Area | Missing test |
|---|---|
| Excel security | ZIP bomb/decompressed limits, every sheet, malformed ZIP, macros/external links/objects |
| Import integrity | duplicate in same workbook, parallel confirmation, race after preview, SQL unique constraint error |
| Token workflow | strategy tamper, DB failure/retry, restart and multi-instance |
| Curriculum | SQL Server dependency-create vs hard-delete race; cascade/restrict behavior |
| Metrics | invalid HSK/type/status, large dataset aggregation/query count, ticket filter semantics |
| Export | `search`, all filters/selected IDs, module schemas and Unicode/formula safety |

## Result

Unit-test count matches reported 468 but is **not acceptance evidence** for P1/P2 SQL and security concerns. Add tests for every row above and run them against `ZhongWenHub_Test` before approval.
