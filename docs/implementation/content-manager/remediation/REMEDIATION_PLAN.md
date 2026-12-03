# CONTENT MANAGER POST-REVIEW REMEDIATION PLAN

- **Branch:** `feature/content-manager-backend-v2`
- **Backend Baseline:** `fb4ad0b920fe138a746eb3641e87c4959605a14e`
- **Independent Review Commit:** `994a4f2`
- **Scope:** Backend (.NET 10, EF Core, SQL Server migrations), automated tests, technical documentation. No Frontend edits (`Fontend/` untouched).
- **Protected Untracked File:** `Backend/tests/ZhongWenHub.IntegrationTests/TeacherBackendV2SqlServerQaTests.cs` (never read, modified, staged, or committed).

---

## 1. Findings Inventory & Verification (RF00)

All 8 findings from `docs/review/content-manager/CODEX_REVIEW_FINDINGS.md` were verified directly against source code at `994a4f2`:

| Finding ID | Severity | Title | Verified Location | Status |
|---|---|---|---|---|
| `CM-REVIEW-FIX-01` | P1 | XLSX decompression/resource exhaustion (ZIP bomb) | `ExcelWorkbookSecurity.cs:46-99` | **CONFIRMED** |
| `CM-REVIEW-FIX-02` | P1 | Import can create duplicate business records & concurrency race | `ContentExcelService.cs:88,117-127,403-589`; `ApplicationDbContext.cs:358,387` | **CONFIRMED** |
| `CM-REVIEW-FIX-03` | P1 | Course hard-delete guard is race-prone & cascade risk | `ContentService.cs:364-407`; `ApplicationDbContext.cs:353-356,377-380` | **CONFIRMED** |
| `CM-REVIEW-FIX-04` | P2 | Preview token cache is not durable or bounded while idle | `ContentExcelService.cs:18-24,134-138` | **CONFIRMED** |
| `CM-REVIEW-FIX-05` | P2 | Confirmation not bound to preview strategy & consumes token before failure | `ContentExcelService.cs:18-22,164-201`; `ContentExcelDtos.cs:30-34` | **CONFIRMED** |
| `CM-REVIEW-FIX-06` | P2 | Workbook (all sheets) and row/reference validation is incomplete | `ExcelWorkbookSecurity.cs:78-96`; `ContentExcelService.cs:375-397,541-545` | **CONFIRMED** |
| `CM-REVIEW-FIX-07` | P2 | Quality metrics filter contract & in-memory scalability gap | `ContentService.cs:28-171` | **CONFIRMED** |
| `CM-REVIEW-FIX-08` | P2 | Export contract fields (`search`, `moderation`, `quality-metrics`) not fully honoured | `ContentExcelController.cs:98-140`; `ContentExcelDtos.cs:46-54`; `ContentExcelService.cs:214-328` | **CONFIRMED** |

### Detailed Verification Notes

1. **`CM-REVIEW-FIX-01` (P1):** `ExcelWorkbookSecurity.ValidateAndBufferXlsxStream` only checks `MaxFileSizeBytes` (10 MB) and `PK\x03\x04` magic bytes, then passes the raw stream directly to `new XLWorkbook(validatedStream)`. There is no pre-parse `ZipArchive` inspection for entry count, per-entry uncompressed size, cumulative uncompressed bytes (measured by actual stream copy, not just ZIP header metadata), compression ratio, or forbidden OOXML parts (`vbaProject.bin`, `externalLink`, `embeddings`, `activeX`, `oleObject`). `OpenValidatedWorkbook` only checks `RangeUsed()` on `Worksheets.First()`.
2. **`CM-REVIEW-FIX-02` (P1):** `PreviewImportAsync` loads `existingKeys` once and never adds accepted workbook keys to `existingKeys`, so two identical rows in the same workbook both preview as `CREATE`. `ApplyImportRowsAsync` does per-row `FirstOrDefaultAsync` read-before-write. `ApplicationDbContext` has non-unique indexes on `units(CourseId, UnitNumber)` and `lessons(CourseId, LessonNumber)`, and no unique constraints on `vocabularies`, `grammar_points`, or `exercises` import keys. Concurrent confirmations can insert duplicate business records.
3. **`CM-REVIEW-FIX-03` (P1):** `ContentService.DeleteCourseAsync` runs independent `AnyAsync` checks on `TeachingClasses`, `TeachingPackages`, `TeacherCurricula`, `Lessons`, and `StudentLessonProgresses` without a serializable transaction or atomic delete guard, while `ApplicationDbContext` configures `DeleteBehavior.Cascade` for `Course -> Units` and `Course -> Lessons`.
4. **`CM-REVIEW-FIX-04` (P2):** `ContentExcelService.PreviewCache` is a process-static `ConcurrentDictionary<string, CachedPreview>` pruned only on a successful `PreviewImportAsync`. Expired tokens accumulate when idle, and tokens are lost on restart or across multiple backend instances. Moving token storage to a database-backed table (`excel_import_previews`) with TTL, atomic consumption, and bounded cleanup resolves durability, multi-instance consistency, and idle eviction.
5. **`CM-REVIEW-FIX-05` (P2):** `CachedPreview` does not store `DuplicateStrategy` or payload hash; `ConfirmImportAsync` uses `dto.DuplicateStrategy` from the client and calls `TryRemove` before `ApplyImportRowsAsync` / `SaveChangesAsync`. A recoverable DB failure destroys the token, and a caller can tamper with the strategy between preview and confirm.
6. **`CM-REVIEW-FIX-06` (P2):** `OpenValidatedWorkbook` only checks `RangeUsed()` on the first worksheet. `ValidateModuleRow` for `question-bank` does not validate `Type`, `Skill`, `Difficulty`, `OptionsPipe` cardinality, `CorrectOptionIndex` bounds, or answer consistency; `lessons` preview does not verify that `CourseCode` exists in DB, causing `CanConfirm = true` at preview and `KeyNotFoundException` after token consumption at confirm.
7. **`CM-REVIEW-FIX-07` (P2):** `ContentService.GetQualityMetricsAsync` does not validate `hskLevel` (1–6), `contentType`, or `status` against allowed domains, materializes all 6 tables + `SupportTickets` via `ToListAsync()` before aggregating in memory, and ignores `hskLevel`/`contentType`/`status`/`from`/`to` on `SupportTickets` (with undocumented behavior).
8. **`CM-REVIEW-FIX-08` (P2):** `ContentExcelService.ExportModuleAsync` accepts `ContentExcelExportFilterDto` (including `Search`, `From`, `To`, `SelectedIds`, `HskLevel`, `Status`), but `Search` (and `From`/`To` on entity exports) is ignored; `quality-metrics` export passes `null` for contentType; `moderation` export only exports `Lessons` instead of all moderatable content types (`COURSE`, `LESSON`, `VOCABULARY`, `GRAMMAR`, `EXERCISE`, `EXAM`).

---

## 2. Dependency Map

```text
RF01 (FIX-01: ExcelWorkbookSecurity pre-parse ZIP/OOXML hardening)
  └──► RF04/FIX-06 (All-sheet dimension checks + module row/DB ref validation)

RF02 (FIX-02: Import duplicate & concurrency + DB unique indexes/migration)
  ├──► RF04/FIX-04 (DB-backed durable preview token table with TTL & eviction)
  └──► RF04/FIX-05 (Bind strategy + payload hash, atomic consume-on-commit)
       └──► RF05 (SQL Server concurrent confirm & unique constraint tests)

RF03 (FIX-03: Course hard-delete atomic transaction + restrictive FK/migration)
  └──► RF05 (SQL Server concurrent dependency-create/publish vs delete tests)

RF04/FIX-07 (Quality metrics validation + SQL-side aggregation)
  └──► RF04/FIX-08 (Export filters Search/From/To + Moderation/Quality schemas)

RF05 (SQL Server ZhongWenHub_Test setup & runtime verification)
  └──► RF06 (Full regression, N01–N06 check, API contract & handover docs)
```

---

## 3. Remediation Matrix & Phase Plan

| Phase | Finding IDs | Target Files | Commit Strategy |
|---|---|---|---|
| **RF00** | Inventory & Plan | `docs/implementation/content-manager/remediation/REMEDIATION_PLAN.md`, `CHECKPOINT.md` | Included in initial/RF01 or dedicated docs |
| **RF01** | `CM-REVIEW-FIX-01` | `ExcelWorkbookSecurity.cs`, `ExcelWorkbookSecurityTests.cs` | Dedicated commit `RF01` |
| **RF02** | `CM-REVIEW-FIX-02` (+ `FIX-04`/`FIX-05` DB schema synergy) | `ContentExcelService.cs`, `ApplicationDbContext.cs`, EF Migration, tests | Dedicated commit `RF02` |
| **RF03** | `CM-REVIEW-FIX-03` | `ContentService.cs`, `ApplicationDbContext.cs`, EF Migration, tests | Dedicated commit `RF03` |
| **RF04** | `CM-REVIEW-FIX-04`, `05`, `06`, `07`, `08` | `ContentExcelService.cs`, `ContentService.cs`, `ContentExcelController.cs`, `ContentController.cs`, tests | Dedicated commit(s) `RF04` |
| **RF05** | SQL Server Integration | `ZhongWenHub.IntegrationTests` (excluding `TeacherBackendV2SqlServerQaTests.cs`) | Dedicated commit `RF05` |
| **RF06** | Regression & Handover | `REMEDIATION_REPORT.md`, `FINDINGS_TRACEABILITY_MATRIX.md`, `SQL_RUNTIME_VERIFICATION.md`, `CODEX_REREVIEW_HANDOVER.md`, `CODEX_FRONTEND_PROMPT.md` | Dedicated commit `RF06` |
