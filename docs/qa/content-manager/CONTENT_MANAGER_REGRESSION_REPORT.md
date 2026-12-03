# CONTENT MANAGER — BACKEND REGRESSION REPORT (`CM07`)

- **Branch:** `feature/content-manager-backend-v2`
- **Build:** `ZhongWenHub.Data`, `ZhongWenHub.Business`, `ZhongWenHub.Api`, `ZhongWenHub.UnitTests` — **0 Errors**.
- **Unit Tests:** All Content Manager & Teacher regression tests executed via `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore`.
- **Bug Traceability:**
  - `CM-BUG-01`: `BACKEND FIXED` (strict `CONTENT_MANAGER` policy preserved; `CM08` pending for FE route guard).
  - `CM-BUG-02`: `BACKEND FIXED` (self-publishing enabled in `ContentService` & `ExamService`; `CM08` pending for FE UI).
  - `CM-BUG-03`: `BACKEND FIXED` (confirmed no BE Version History; `CM10` pending for FE removal).
  - `CM-BUG-04`: `BACKEND FIXED` (`DeleteCourseAsync` guard + `ArchiveCourseAsync`; `CM09` pending for FE UI).
  - `CM-BUG-05`: `OPEN` (Frontend-only, `CM08`).
  - `CM-BUG-06` & `CM-BUG-07`: `BACKEND FIXED` (`GET /api/v1/content/quality-metrics`; `CM10` pending for FE integration).
  - `CM-BUG-08`: `OPEN` (Frontend-only, `CM10`/`CM12`).
- **SQL Server Relational Integration Tests:** **BLOCKED** (`ZHONGWENHUB_TEST_SQLSERVER_CS` not configured; `ZhongWenHub_Dev` protected by Zero-Write policy).
