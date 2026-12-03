# EXCEL IMPORT / EXPORT API CONTRACT (`CM05`–`CM06`)

- **Base Route:** `/api/v1/content/excel`
- **Authorization:** `[Authorize(Policy = PolicyConstants.ContentManagementAccess)]` (`CONTENT_MANAGER` only).
- **Library:** `ClosedXML 0.105.1` (`.xlsx` only, max 10 MB, max 5 sheets, max 5000 rows, max 50 cols, ZIP `PK\x03\x04` signature check, formula-injection neutralization on export, full Unicode support).

## 1. Import Flow (Modules: `vocabularies`, `grammar`, `question-bank`, `lessons`)
1. **Download Template:** `GET /api/v1/content/excel/{module}/template` -> `.xlsx` file.
   - `vocabularies`: `Hanzi`, `Traditional`, `Pinyin`, `MeaningVi`, `MeaningEn`, `HskLevel`, `PartOfSpeech`
   - `grammar`: `Code`, `Title`, `PinyinTitle`, `HskLevel`, `Category`, `StructureFormula`, `Explanation`, `Difficulty`
   - `question-bank`: `Title`, `Type`, `Skill`, `HskLevel`, `Difficulty`, `Instruction`, `PromptHanzi`, `PromptPinyin`, `OptionsPipe`, `CorrectOptionIndex`, `CorrectAnswer`, `Explanation`
   - `lessons`: `CourseCode`, `LessonNumber`, `TitleZh`, `TitleVi`, `Pinyin`, `Summary`, `DurationMinutes`, `XpReward`
2. **Preview Import (Dry-Run, No DB Write):**
   - `POST /api/v1/content/excel/{module}/preview?duplicateStrategy=SKIP|UPDATE` (`multipart/form-data`, `file`)
   - Returns `ExcelImportPreviewDto`: `previewToken` (15-min TTL, user-scoped, one-time use), `canConfirm` (`true` when `errorCount == 0 && totalRows > 0`), `createCount`, `updateCount`, `skipCount`, `errorCount`, `errorWorkbookBase64`, `rows[]`.
3. **Confirm Import (Atomic Transaction, Default `Status = "DRAFT"`):**
   - `POST /api/v1/content/excel/{module}/confirm` (`{ "previewToken": "...", "duplicateStrategy": "SKIP" | "UPDATE" }`)
   - Returns `ExcelImportCommitResultDto`: `createdCount`, `updatedCount`, `skippedCount`, `defaultStatus: "DRAFT"`, `committedAtUtc`.

## 2. Export Flow (Modules: `vocabularies`, `grammar`, `question-bank`, `lessons`, `curriculum`, `exams`, `moderation`, `quality-metrics`)
- `GET /api/v1/content/excel/{module}/export?hskLevel=&status=&search=&from=&to=` -> `.xlsx`
- `POST /api/v1/content/excel/{module}/export` (`ContentExcelExportFilterDto`: `{ hskLevel, status, search, from, to, selectedIds[] }`) -> `.xlsx` (exports all matching rows without pagination limit).
