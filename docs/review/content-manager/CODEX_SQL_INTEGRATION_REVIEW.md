# SQL Server Integration Review

## Runtime status: BLOCKED

`ZHONGWENHUB_TEST_SQLSERVER_CS` was absent at review time. Per workspace policy, no integration/E2E test was redirected to `ZhongWenHub_Dev` or production, and no data was written.

## Static SQL observations

- `ApplicationDbContext.cs:353-356` and `377-380` configure Course → Unit/Lesson cascade deletion.
- `ApplicationDbContext.cs:358` and `387` create non-unique business indexes for units/lessons.
- `DeleteCourseAsync` (`ContentService.cs:364-405`) makes multiple checks before delete without a transaction/isolation guard.
- `ConfirmImportAsync` opens a transaction only on relational providers, but application read-before-write checks need database constraints/isolation for concurrent writers.

## Required safe setup

1. Provision an isolated SQL Server database named `ZhongWenHub_Test`, with a test-only least-privilege login.
2. Set `ZHONGWENHUB_TEST_SQLSERVER_CS` only in the integration-test environment.
3. Apply/reset schema exclusively in that database and run the integration suite.
4. Confirm the connection database name in test bootstrap and fail closed unless it is `ZhongWenHub_Test`.

## Required SQL scenarios

- two contexts: dependency creation racing course hard delete;
- course deletion cascade/restrict behavior for units, lessons, class snapshots and progress;
- parallel workbook confirms with equal business keys;
- transaction rollback on late invalid foreign key;
- migration assertions for new unique/restrict constraints.

Until these scenarios pass, N04/N06 cannot be verified at the SQL Server boundary.
