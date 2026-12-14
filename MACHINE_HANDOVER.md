# ZhongWenHub — Machine Migration Handover Guide

## 1. Source & SQL Server Target
- **Repository:** `https://github.com/nguyen2234/ZhongWenHub`
- **Branch:** `feature/course-unification` (PR #49)
- **SQL Server Instance:** `.\SQLEXPRESS`
- **Primary Databases (transferred manually by owner):** `ZhongWenHub_Dev`, `ZhongWenHub_Test`
- **Startup Safety:** Never start Backend against an unverified database and never auto-migrate or auto-seed into `ZhongWenHub_Dev`.

## 2. New Machine Automated Setup (Anti / Operator)
1. Copy the single encrypted bundle `ZhongWenHub_Handover_<timestamp>.zwhpkg` and `ZhongWenHub_Handover_<timestamp>.zwhpkg.sha256` to the new machine (for example `D:\ZhongWenHub_Handover\`).
2. Clone `feature/course-unification` or run `Import-Workspace.ps1` directly from the cloned `scripts/migration/` directory:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File D:\ZhongWenHub\scripts\migration\Import-Workspace.ps1 `
     -BundlePath D:\ZhongWenHub_Handover\ZhongWenHub_Handover_<timestamp>.zwhpkg `
     -TargetRoot D:\ZhongWenHub
   ```
   Enter the decryption passphrase interactively when prompted.
3. Verify the restored environment (without running full regression or Playwright):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File D:\ZhongWenHub\scripts\migration\Verify-Workspace.ps1 `
     -WorkspaceRoot D:\ZhongWenHub `
     -BundlePath D:\ZhongWenHub_Handover\ZhongWenHub_Handover_<timestamp>.zwhpkg
   ```
4. Restore `ZhongWenHub_Dev` and `ZhongWenHub_Test` onto `.\SQLEXPRESS` before starting Backend.

## 3. Mandatory Re-Authentication on New Machine (Windows / DPAPI)
- **Admin AI Provider API Key:** Encrypted in SQL Server `ai_provider_configs` using the old machine's Windows DPAPI DataProtection key. Re-enter and verify/save the AI Provider API Key in Admin AI Management after database restore.
- **CLI / IDE Credentials:** Re-authenticate `gh`, `codex`, and IDE Git credentials on the new machine.
