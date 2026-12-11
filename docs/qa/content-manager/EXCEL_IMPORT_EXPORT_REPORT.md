# EXCEL IMPORT / EXPORT IMPLEMENTATION REPORT (`CM05`–`CM06`)

- **Library:** `ClosedXML 0.105.1` (MIT license, already present in `ZhongWenHub.Business.csproj`).
- **Security Controls:** Extension `.xlsx` check, 10 MB size cap, `PK\x03\x04` ZIP signature verification, max 5 worksheets / 5000 rows / 50 columns, formula-injection neutralization on export (`=`, `+`, `-`, `@`, `\t`, `\r`), user-scoped 15-min single-use `PreviewToken`, atomic relational transaction on confirm.
- **Supported Import Modules:** `vocabularies`, `grammar`, `question-bank`, `lessons` (default `Status = "DRAFT"`, `SKIP` or `UPDATE` duplicate strategy).
- **Supported Export Modules:** `vocabularies`, `grammar`, `question-bank`, `lessons`, `curriculum`, `exams`, `moderation`, `quality-metrics` (full dataset + filter + `selectedIds`, no pagination limit).
