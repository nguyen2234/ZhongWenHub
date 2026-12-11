# Remediation Plan

## Release blockers

1. **CM-REVIEW-FIX-01:** Add archive-level XLSX limits and unsafe-part policy before ClosedXML parsing.
2. **CM-REVIEW-FIX-02:** Make import business keys atomic: in-file duplicate detection, SQL unique constraints/migration, deterministic conflict behavior, and concurrency tests.
3. **CM-REVIEW-FIX-03:** Make N04 hard-delete enforcement atomic and eliminate unintended cascade risk; verify in SQL Server.

## Before frontend acceptance

4. **CM-REVIEW-FIX-05:** Bind confirmation to preview payload/strategy and recover safely from failed commits.
5. **CM-REVIEW-FIX-06:** Complete question/reference validation at preview and enforce all-sheet limits.
6. **CM-REVIEW-FIX-04:** Move preview state to a TTL-enabled distributed/durable store or formally constrain deployment to a single instance with bounded eviction.
7. **CM-REVIEW-FIX-07:** Validate metrics filters and aggregate in SQL.
8. **CM-REVIEW-FIX-08:** Implement or correct documentation for ignored filters and export schemas.

## Verification gate

- Run build and all unit tests.
- Run new SQL Server integration tests only with `ZHONGWENHUB_TEST_SQLSERVER_CS` targeting `ZhongWenHub_Test`.
- Exercise hostile XLSX fixtures under controlled resource limits.
- Contract-test every documented endpoint/status/error/filter against frontend fixtures.
- Re-review migrations and final generated SQL execution plans for metrics/export.

Do not merge into `main` until the blockers pass this gate.
