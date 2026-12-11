# Findings Verification Matrix — R08

Reviewed 994a4f2..b4bd54ee645841ec51559b79c76d205b513a304c. SQL runtime is blocked because ZHONGWENHUB_TEST_SQLSERVER_CS is unset.

| Finding | Sev. | Status | Evidence / residual risk |
|---|---:|---|---|
| CM-REVIEW-FIX-01 XLSX exhaustion | P1 | VERIFIED FIXED | Pre-parse ZIP checks enforce entry, actual per-entry/total decompressed size, compression ratio and forbidden parts; all-sheet dimensions/formula checks run before import. Both new and legacy pipelines use validation. Unit tests pass. |
| CM-REVIEW-FIX-02 duplicate/concurrent imports | P1 | PARTIALLY FIXED | In-workbook detection, normalized keys, serializable confirm, unique indexes exist; unit tests pass. SQL was not rerun. RF02 creates unique indexes without handling legacy duplicate rows, so upgrade fails if duplicate business keys exist. |
| CM-REVIEW-FIX-03 hard-delete race | P1 | PARTIALLY FIXED | Serializable delete, dependency checks and restrictive FKs are implemented. Unit tests pass; SQL race/FK behavior not rerun. Changed Cascade/SetNull semantics need runtime regression verification. |
| CM-REVIEW-FIX-04 token persistence/expiry | P2 | VERIFIED FIXED | DB-backed previews with actor/module/expiry/consumption and cleanup on preview creation; unit tests cover cross-instance and pruning. |
| CM-REVIEW-FIX-05 token tampering/consumption | P2 | VERIFIED FIXED | Stored strategy/hash checked; consumption is in transaction and rollback preserves token. Unit tests cover tampering/retry. |
| CM-REVIEW-FIX-06 workbook/row validation | P2 | VERIFIED FIXED | All sheets checked; question-bank fields and lesson course references checked at preview. Unit tests pass. |
| CM-REVIEW-FIX-07 metrics | P2 | PARTIALLY FIXED | Domains validated and grouped aggregates/ticket counts are SQL expressions. Unit tests pass; SQL translation/plan remains unverified. |
| CM-REVIEW-FIX-08 export contract | P2 | VERIFIED FIXED | Search/date/selected IDs/ContentType and six moderation types are handled in source; unit tests pass. |

## New finding

**R08-NEW-01 — P2 — STILL OPEN.** ContentExcelService.cs:193 uses static TokenLocks.GetOrAdd(dto.PreviewToken, ...) and never removes entries. Any distinct submitted token (including invalid strings) allocates a process-lifetime SemaphoreSlim; repeated authorized calls can grow memory without bound. Replace with a bounded keyed-lock mechanism or DB atomic claim/row locking and add a regression test.

## SQL test evidence limits

RF05_ConcurrentImportConfirm_TwoTokensSameBusinessKey_DoesNotDuplicate swallows both task outcomes and only checks final row count; it does not establish exactly one confirm succeeded. Delete race only checks preservation if the package exists and does not assert the other terminal state. No concurrent publish-vs-delete test is present despite the handover description.
## Review of remediation unit-test quality

The new tests have useful targeted assertions: ZIP bomb/entry/size limits and forbidden parts, workbook duplicate strategies, token owner/module/expiry/strategy, rollback retry, normalized business keys, course dependency guards, snapshot preservation, filter validation, more than 150-row metrics, and export output. They provide useful unit-level regression coverage and the full 507-test suite passes.

Limitations: EF InMemory does not model SQL isolation, FK enforcement, unique-index creation, or query translation; it cannot substantiate P1 concurrency/integrity guarantees. RF03_ConcurrentPublishAndDelete_NeverDeletesPublishedCourse publishes to completion before invoking delete, so it tests the guard, not a race. RF04_FIX08 directly checks Search and a COURSE quality filter but does not assert From/To, SelectedIds, or each moderation module. These are coverage gaps, not failures of the passing tests.
