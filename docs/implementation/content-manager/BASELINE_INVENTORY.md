# CONTENT MANAGER — BASELINE INVENTORY (CM00)

- **Branch at start:** `feature/teacher-backend-v2` (`63c8a19`), switched safely to `feature/content-manager-backend-v2`.
- **Excel Library:** `ClosedXML` v`0.105.1` already referenced in `Backend/src/Business/ZhongWenHub.Business.csproj`.
- **Existing Content Manager Backend Controllers:**
  - `ContentController.cs` (`/api/v1/content/*` + `/api/v1/admin/*` aliases — courses, units, lessons, vocabularies, grammar, exercises, characters)
  - `ExamsController.cs` (`/api/v1/exams/*`)
  - `QuestionBankController.cs` (`/api/v1/question-bank/*`)
  - `VideosController.cs` (`/api/v1/videos/*`)
  - `SupportTicketsController.cs` (`/api/v1/support/tickets/escalated/content-manager*`)
- **Existing Excel Support:** `ContentService` already implements `GenerateVocabularyExcelTemplateAsync`, `ExportVocabulariesExcelAsync`, `ImportVocabulariesFromExcelAsync` (with `dryRun` preview, no confirmation token or formula-injection guard yet).
- **Test Environment:**
  - `ZhongWenHub.UnitTests`: 462/462 PASS (baseline).
  - `ZHONGWENHUB_TEST_SQLSERVER_CS`: not configured (`TEST_DB_SET=false`). Relational SQL Server execution will be reported as `BLOCKED` until a dedicated `_Test` instance is configured.
