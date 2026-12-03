# Independent Content Manager Backend Review

- **Reviewed branch:** `feature/content-manager-backend-v2`
- **Baseline:** `74c1eff`; **reviewed handover HEAD:** `fb4ad0b920fe138a746eb3641e87c4959605a14e`
- **Scope:** CM00–CM07 (`74c1eff..fb4ad0b`), source and documentation review; no application-source change.
- **Decision:** **CHANGES REQUIRED**. Frontend handover is blocked by P1 import integrity/security and hard-delete concurrency issues.

## Execution evidence

| Check | Result |
|---|---|
| `dotnet build Backend/ZhongWenHub.sln --no-restore` | PASS, 0 warnings, 0 errors (03-12-2026) |
| Unit tests | PASS: 468/468, 0 failed, 0 skipped, 12 s |
| SQL Server integration | **BLOCKED**: `ZHONGWENHUB_TEST_SQLSERVER_CS` is not set; Dev/production were not used |
| Dependency vulnerability query | `ClosedXML 0.105.1`; `dotnet list ... --vulnerable --include-transitive` reported none from configured sources |

## Finding count

| Severity | Count |
|---|---:|
| P0 | 0 |
| P1 | 3 |
| P2 | 5 |
| P3 | 0 |

See [CODEX_REVIEW_FINDINGS.md](CODEX_REVIEW_FINDINGS.md) for evidence and remediation.

## Requirement result

| Rule | Result | Evidence / caveat |
|---|---|---|
| N01 | PASS (static) | `DependencyInjection.cs:159-160` policy only requires `CONTENT_MANAGER`; controllers apply it. Legacy admin mutation aliases therefore reject Admin, intentionally breaking prior access. |
| N02 | PASS (static) | Content Manager is authorized for publishing workflow; no approval role gate found in reviewed path. |
| N03 | PASS (static, limited) | No Content Manager version/restore endpoint found. Existing teacher/class snapshots remain outside this change; runtime SQL verification remains blocked. |
| N04 | FAIL | Guard covers status/dependencies at read time, but delete check and delete are not atomic; course child relations still cascade. |
| N05 | PARTIAL | Metrics use real EF queries without 100-row cap, but fully materialize records and do not validate filters. |
| N06 | FAIL | Excel flow exists, but decompression protection, import duplicate integrity, durable confirmation and validation are insufficient. |

## Readiness

The API surface is usable for prototyping, but **not stable for frontend handover/production integration** until P1 fixes and their SQL Server tests pass. P2 items should be resolved before acceptance because several are documented API promises.
