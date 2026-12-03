# EXCEL IMPORT / EXPORT TEST MATRIX (`CM05`–`CM06`)

| Test ID | Scope | Expected | Actual / Status |
|---|---|---|---|
| EX-01 | Security: `.csv` / non-`.xlsx` extension | Reject `400 Bad Request` (`ArgumentException`) | PASS (`ContentExcelServiceTests`) |
| EX-02 | Security: Fake `.xlsx` without `PK\x03\x04` signature | Reject `400 Bad Request` | PASS (`ContentExcelServiceTests`) |
| EX-03 | Security: Formula injection (`=CMD`, `+1`) on export | Neutralized as text (`HasFormula == false`, `XLDataType.Text`) | PASS (`ContentExcelServiceTests`) |
| EX-04 | Flow: Preview does not write DB; Confirm writes `DRAFT` | DB empty after preview; `Status = "DRAFT"` after confirm | PASS (`ContentExcelServiceTests`) |
| EX-05 | Security: PreviewToken bound to actor & single-use | Wrong user & replay confirm rejected | PASS (`ContentExcelServiceTests`) |
| EX-06 | Unicode: Simplified, Traditional, Pinyin tones, Vietnamese | Preserved accurately | PASS (`ContentExcelServiceTests`) |
| EX-07 | Modules: `vocabularies`, `grammar`, `question-bank`, `lessons` | Template -> Preview -> Confirm works | PASS (`ContentExcelServiceTests`) |
| EX-08 | Exports: `curriculum`, `exams`, `moderation`, `quality-metrics` | Non-empty `.xlsx` generated | PASS (`ContentExcelServiceTests`) |
