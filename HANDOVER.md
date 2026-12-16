# ZhongWenHub — Machine Transfer Handover (`HANDOVER.md`)

**Generated:** 2026-12-16  
**Repository:** `https://github.com/nguyen2234/ZhongWenHub.git`  
**Active Branch:** `codex/sepay-live-fullstack`  

---

## 1. Current State & Progress
- **Active Work:** `codex/sepay-live-fullstack` (SePay live fullstack integration, Question Bank admin approval, Admin Grammar & Exercise Bank UI refinements, YouTube transcript import).
- **Uncommitted WIP:** All local code/doc changes at transfer time are committed into a WIP checkpoint commit on `codex/sepay-live-fullstack` and pushed to `origin/codex/sepay-live-fullstack`.
- **Database:** `ZhongWenHub_Dev` on `.\SQLEXPRESS` backed up to `D:\ZhongWenHub_Transfer_Backup_20261216\db\ZhongWenHub_Dev_20261216.bak` (`RESTORE VERIFYONLY` passed).
- **Media / Uploads:** `Backend/src/Api/wwwroot/uploads` (44 files, ~97.5 MB) backed up to `D:\ZhongWenHub_Transfer_Backup_20261216\uploads\`.
- **Unresolved / Open Items:**
  - PR #60 final review and merge gate.
  - Any in-progress WIP in Question Bank / Admin Grammar / SePay polling needs final acceptance verification on the new machine.

---

## 2. Environment & Dependencies
| Component | Version on Source Machine |
|---|---|
| .NET SDK | `10.0.404` |
| Node.js | `v24.20.0` |
| Bun | `1.4.3` |
| Python | `3.12.0` (for `import_transcript.py` / `requirements.txt`) |
| Database | SQL Server Express (`.\SQLEXPRESS`), DB `ZhongWenHub_Dev` |

---

## 3. Secrets & Local Configuration (NOT in Git)
Configure these locally on the new machine (never commit secrets):
1. **Frontend (`Fontend/.env.local`):** Copy from `D:\ZhongWenHub_Transfer_Backup_20261216\env\Fontend.env.local` to `D:\ZhongWenHub\Fontend\.env.local`.
2. **Backend (`appsettings.Development.json` / `dotnet user-secrets`):**
   - `ConnectionStrings:DefaultConnection`: `Server=.\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;`
   - `JwtSettings:Secret`: 32+ byte signing secret
   - `Gemini:ApiKey`: Gemini API key (if testing AI features)
   - `SePay`: API token via Admin UI (`/management/admin/payments`) or local config.

---

## 4. Restore Steps on New Machine
1. **Clone & Checkout:**
   ```powershell
   git clone https://github.com/nguyen2234/ZhongWenHub.git D:\ZhongWenHub
   cd D:\ZhongWenHub
   git checkout codex/sepay-live-fullstack
   ```
2. **Verify Backup Checksums:**
   ```powershell
   cd D:\ZhongWenHub_Transfer_Backup_20261216
   Get-FileHash -Algorithm SHA256 -Path db\ZhongWenHub_Dev_20261216.bak
   ```
   Compare with `SHA256SUMS.txt`.
3. **Restore Database (`.\SQLEXPRESS`):**
   ```powershell
   sqlcmd -S .\SQLEXPRESS -E -C -Q "RESTORE DATABASE [ZhongWenHub_Dev] FROM DISK = N'D:\ZhongWenHub_Transfer_Backup_20261216\db\ZhongWenHub_Dev_20261216.bak' WITH REPLACE, RECOVERY;"
   ```
4. **Restore Uploads & Env:**
   ```powershell
   Copy-Item "D:\ZhongWenHub_Transfer_Backup_20261216\uploads\*" "D:\ZhongWenHub\Backend\src\Api\wwwroot\uploads\" -Recurse -Force
   Copy-Item "D:\ZhongWenHub_Transfer_Backup_20261216\env\Fontend.env.local" "D:\ZhongWenHub\Fontend\.env.local" -Force
   ```
5. **Install Dependencies & Run:**
   - **Backend:**
     ```powershell
     cd D:\ZhongWenHub\Backend\src\Api
     dotnet restore
     $env:ASPNETCORE_ENVIRONMENT = "Development"
     $env:ASPNETCORE_URLS = "http://127.0.0.1:5000"
     dotnet run --no-launch-profile
     ```
   - **Frontend:**
     ```powershell
     cd D:\ZhongWenHub\Fontend
     bun install
     bun run dev
     ```
6. **AI Context:** Read `AGENTS.md`, `MACHINE_HANDOFF.md`, `HANDOVER.md`, and `RESUME_PROMPT.md`.
