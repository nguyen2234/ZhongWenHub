# ZhongWenHub — Machine Handoff Guide

## 1. Repository & Branch State
- **Repository**: `https://github.com/nguyen2234/ZhongWenHub.git`
- **Active Branch**: `codex/sepay-live-fullstack`
- **Base Checkpoint**: `56b3bc20bf3b5f5afc7beae855fac8e44b82ab5e` (*Enable automatic SePay polling and bounded reconciliation*) + local uncommitted feature work committed in the handoff commit on this branch.

## 2. Current Progress & In-Progress Work
- **Completed / Integrated**:
  - SePay / VietQR payment flow, wallet top-up & withdrawal modals, VIP subscription & wallet checkout, and Admin SePay payment management (`AdminSePayController`, `AdminVietQrPaymentsPage`).
  - EF Core migrations up to `20261214120000_AddOriginalFileNameToUploadAssets` (note: `ZhongWenHub_Dev` on the new machine will need `dotnet ef database update` if restored from an older backup).
- **In-Progress / Remaining**:
  - Finalize and run regression tests for the latest uncommitted batch (VIP error analysis, lesson/exercise/audio asset updates, and subscription components).
  - Complete PR #60 final review and merge gate when ready.

## 3. Prerequisites on New Machine
- **.NET SDK**: `.NET 10.0` (`C:\Program Files\dotnet`)
- **Frontend Runtime**: `Bun` (v1.4+) and `Node.js` (for Playwright)
- **Database**: `SQL Server Express` (`.\SQLEXPRESS`) with `ZhongWenHub_Dev` restored/attached.

## 4. Local Configuration (No Secrets in Git)
Configure the following locally (via `appsettings.Development.json`, `dotnet user-secrets`, or environment variables) — **never commit real keys**:
- `ConnectionStrings:DefaultConnection`:
  `Server=.\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;`
- `JwtSettings:Secret`: 32+ byte signing secret for local development.
- `Gemini:ApiKey`: Gemini API key for AI Tutor / AI Learning Engine (if testing AI features).
- `SePay`: Configure API Token via Admin UI (`/management/admin/payments`) or local config; do not enable LIVE polling in shared/test environments unless explicitly authorized.

## 5. Setup & Startup Commands

### Backend (Port 5000)
```powershell
cd D:\ZhongWenHub\Backend\src\Api
$env:ASPNETCORE_ENVIRONMENT = "Development"
$env:ASPNETCORE_URLS = "http://127.0.0.1:5000"
dotnet restore
dotnet run --no-launch-profile
```

### Frontend (Port 5173, proxies `/api` to `http://127.0.0.1:5000`)
```powershell
cd D:\ZhongWenHub\Fontend
bun install
bun run dev
```

### Database Migrations (only when updating `ZhongWenHub_Dev`)
```powershell
cd D:\ZhongWenHub
$env:ASPNETCORE_ENVIRONMENT = "Development"
$env:ZH_ALLOW_DEVELOPMENT_MIGRATIONS = "true"
$env:ZH_MIGRATION_EXPECTED_SERVER = "<YOUR_SQL_SERVER_INSTANCE>"
$env:ConnectionStrings__DefaultConnection = "Server=.\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;"
dotnet ef database update --project Backend/src/Data/ZhongWenHub.Data.csproj --startup-project Backend/src/Api/ZhongWenHub.Api.csproj
```
