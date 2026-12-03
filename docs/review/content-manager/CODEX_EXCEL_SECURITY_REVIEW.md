# Excel Security Review

## Controls observed

| Control | Result |
|---|---|
| `.xlsx` extension, MIME and 10 MB declared/stream checks | Present |
| ZIP magic bytes | Present |
| Parse failure mapping | Present |
| Worksheet count (1–5) | Present after parser construction |
| First-sheet row/column caps | Present |
| Formula-injection protection in generated exports | Present: prefixes `= + - @ tab CR` |
| ClosedXML package | `0.105.1`; vulnerability query found none from configured NuGet sources |

## Security gaps

- ZIP magic is not a full XLSX structural/security validation.
- No pre-parse ZIP entry count, cumulative decompressed-size, per-entry size, or compression-ratio enforcement.
- Limits cover only the first worksheet; other sheets may have unbounded used range.
- No explicit policy/rejection for macro, external-link or embedded-object package parts.
- `XLWorkbook` is reached before content expansion protections, so malformed/resource-heavy payloads still consume parser resources.

These gaps correspond to **CM-REVIEW-FIX-01** and **CM-REVIEW-FIX-06**. They are static findings; no hostile payload was run against a service environment.

## Acceptance tests

Use controlled fixtures for normal XLSX, invalid ZIP, high compression ratio, oversized XML, oversized secondary sheet, macro/external-link/object parts, formula-leading values, Chinese/Pinyin/Vietnamese text, and 10 MB boundaries. Assert rejection before ClosedXML parsing where applicable.
