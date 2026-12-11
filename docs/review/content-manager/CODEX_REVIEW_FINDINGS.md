# Review Findings

All items below are **static-analysis findings** unless marked otherwise. No finding is represented as runtime reproduced. Line references are at reviewed HEAD `fb4ad0b`.

## CM-REVIEW-FIX-01 — P1 — XLSX decompression/resource exhaustion

- **Rule:** N06. **Path/lines:** `Backend/src/Business/Content/Excel/ExcelWorkbookSecurity.cs:46-98`.
- **Evidence:** input buffering limits compressed bytes to 10 MB and checks `PK`; `XLWorkbook` is then constructed without inspecting ZIP entries, cumulative uncompressed size, or compression ratio. Sheet dimensions are checked only after parsing.
- **Reproduction:** upload a syntactically valid XLSX/ZIP whose compressed payload is below 10 MB but whose worksheet XML expands very large.
- **Expected / actual:** request should be rejected before expensive expansion / parser may allocate CPU and memory before any decompressed-size policy applies.
- **Root cause & impact:** compressed-size-only policy permits ZIP bomb resource exhaustion on the Content Manager endpoint.
- **Fix:** inspect archive entries before ClosedXML; cap entry count, cumulative uncompressed size, per-entry size and ratio; reject unsupported embedded/external/macro parts; enforce every sheet’s dimensions.
- **Regression tests:** crafted high-ratio ZIP, large second sheet, malformed archive, macro/external-link payload. **Status:** static, unresolved.

## CM-REVIEW-FIX-02 — P1 — Import can create duplicate business records

- **Rule:** N06/data integrity. **Paths/lines:** `ContentExcelService.cs:88,117-126,422-546`; `ApplicationDbContext.cs:358,387`.
- **Evidence:** preview loads database keys once but does not add accepted workbook keys; two equal rows are both `CREATE`. Confirm performs read-before-write per row. `(CourseId, UnitNumber)` and `(CourseId, LessonNumber)` indexes are non-unique; no transaction isolation/unique constraint protects parallel confirms.
- **Reproduction:** preview/confirm an XLSX with two same business keys, or concurrently confirm equivalent workbooks in separate requests.
- **Expected / actual:** one canonical row or deterministic SKIP/UPDATE / duplicate rows can be inserted.
- **Root cause & impact:** application-level duplicate checks are not an SQL invariant; data used by curriculum/question workflows can become ambiguous.
- **Fix:** detect in-file duplicates; define canonical keys; add suitable unique indexes/migration; handle `DbUpdateException` deterministically and use a transaction/isolation strategy.
- **Regression tests:** same-workbook duplicate, concurrent SQL Server confirmations, duplicate after preview. **Status:** static, unresolved.

## CM-REVIEW-FIX-03 — P1 — Course hard-delete guard is race-prone

- **Rule:** N04. **Paths/lines:** `ContentService.cs:364-405`; `ApplicationDbContext.cs:353-356,377-380`.
- **Evidence:** dependency/progress checks run in independent queries before `Remove/SaveChanges`; no serializable transaction/concurrency guard. Units and lessons still configure cascade delete from course.
- **Reproduction:** begin deletion of a DRAFT course; insert a TeachingClass/package/progress dependency after its corresponding `AnyAsync` and before `SaveChanges`.
- **Expected / actual:** delete is rejected once the course becomes used / race can remove course and cascade child curriculum or conflict depending on FK timing.
- **Root cause & impact:** business invariant is not enforced atomically at database boundary; risk of data loss/inconsistent delete semantics.
- **Fix:** use a serializable transaction or a guarded conditional delete plus restrictive FK behaviour; verify all dependent tables and add a migration where required.
- **Regression tests:** two SQL Server contexts exercising dependency-create vs delete; assert no course/lesson/progress loss. **Status:** static; SQL runtime verification blocked.

## CM-REVIEW-FIX-04 — P2 — Preview token cache is not durable or bounded while idle

- **Rule:** N06. **Path/lines:** `ContentExcelService.cs:18-24,131-138`.
- **Evidence:** process-static `ConcurrentDictionary`; expired entries are pruned only upon a later successful preview. Restart and another instance do not share tokens.
- **Reproduction:** generate a preview, restart/switch instance, then confirm; or let many tokens expire while no later preview arrives.
- **Expected / actual:** 15-minute flow remains reliably defined and expired records are reclaimed / confirmation fails across restart/instances and memory can retain idle expired payloads.
- **Fix:** distributed cache/database-backed token state with TTL and payload bounds; background eviction. **Tests:** restart, cross-instance, idle-expiry memory/TTL. **Status:** static.

## CM-REVIEW-FIX-05 — P2 — Confirmation is not bound to preview strategy and consumes token before failure

- **Rule:** N06. **Path/lines:** `ContentExcelService.cs:18-22,164-201`; `ContentExcelDtos.cs:30-34`.
- **Evidence:** cache omits duplicate strategy; confirm accepts client-controlled strategy. `TryRemove` occurs before transaction/application of rows.
- **Reproduction:** preview `SKIP`, confirm same token with `UPDATE`; induce referential/DB failure after token removal.
- **Expected / actual:** confirmation applies the reviewed decision and recoverable failure preserves/reissues token / caller can change decision and failed import loses token.
- **Fix:** persist a hash of validated payload and strategy; use server-side strategy only; consume token after successful commit or mark it retryable/idempotent with failure state. **Tests:** strategy tamper, DB failure then retry. **Status:** static.

## CM-REVIEW-FIX-06 — P2 — Workbook and row validation is incomplete

- **Rule:** N06. **Paths/lines:** `ExcelWorkbookSecurity.cs:78-96`; `ContentExcelService.cs:375-384,541-545`.
- **Evidence:** row/column limits apply only to first sheet. Question-bank validation does not validate type/skill/difficulty, option cardinality, index bounds or answer consistency. Lesson preview validates only course-code syntax; existence is deferred to confirm.
- **Expected / actual:** preview is a truthful preflight / it may say `CanConfirm=true`, later fail after token consumption.
- **Fix:** validate every worksheet and all module invariants/references in preview; explicitly reject unsafe workbook parts. **Tests:** invalid options/index/enums, unknown course, oversized second sheet. **Status:** static.

## CM-REVIEW-FIX-07 — P2 — Quality metrics filter contract and scalability gap

- **Rule:** N05. **Path/lines:** `ContentService.cs:28-169`.
- **Evidence:** six filtered datasets and tickets use `ToListAsync`, then all counts/distributions are computed in memory. `hskLevel`, `contentType`, `status` are normalized but not validated against documented domains; invalid content type returns zero-valued datasets rather than 400. Tickets ignore supplied filters.
- **Expected / actual:** validated contract and SQL-side aggregation / unbounded transfer/allocation and ambiguous results for invalid filters.
- **Fix:** validate enums/ranges in controller/service; aggregate/group in SQL and document ticket-filter semantics. **Tests:** invalid filters, >100/large dataset, query-count/performance assertions. **Status:** static.

## CM-REVIEW-FIX-08 — P2 — Export contract fields are not fully honoured

- **Rule:** N06/API handover. **Paths/lines:** `ContentExcelController.cs:98-140`; `ContentExcelDtos.cs:46-54`; `ContentExcelService.cs:224-327`.
- **Evidence:** controller accepts `search` and DTO exposes `Search`, but reviewed export implementation does not apply it. Quality-metrics export invokes metrics without content type; moderation export contains lesson data only, narrower than the handover wording.
- **Expected / actual:** documented filters/datasets affect output / frontend receives a successful workbook with silently ignored scope.
- **Fix:** implement or remove/document unsupported filters and define moderation/quality export schemas. **Tests:** each filter, selected IDs, Unicode/formula safety and round trip where promised. **Status:** static.
