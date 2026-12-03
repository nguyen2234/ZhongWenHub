# SQL Runtime Re-review — R08

## Runtime gate

ZHONGWENHUB_TEST_SQLSERVER_CS was **UNSET**. No SQL tests or migration commands were run because target identity could not be verified. Prior reported 6/6 is historical evidence, not independently reproduced. No Dev/Production database was contacted.

| Check | Result |
|---|---|
| Backend solution build | PASS, 0 warnings, 0 errors |
| Full backend unit tests | PASS, 507 passed, 0 failed, 0 skipped |
| ContentManagerSqlServerTests | BLOCKED, test connection unset |
| Teacher/Student SQL regression tests | BLOCKED, test connection unset |
| Baseline-to-head migration | BLOCKED, no verified target |

## SQL test source review

The suite includes real assertions for unique constraints, same-token confirmation, rollback/token retention, restrictive FK behavior, and archive preservation. The two-token business-key race swallows both outcomes and only checks final row count, so it does not establish one success and one skip/rejection. The delete race only verifies preservation if package creation wins; it does not assert the alternate valid result. No concurrent publish-vs-delete test is present.

The fixture fails closed unless InitialCatalog is exactly ZhongWenHub_Test. Configure a dedicated test-only account, verify catalog/server identity, and run ContentManagerSqlServerTests plus relevant Teacher/Student SQL regressions.
