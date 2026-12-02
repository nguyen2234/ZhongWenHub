# MIGRATION-BOOTSTRAP-REPORT

- **Timestamp**: `2026-11-27T17:50:00+07:00`
- **Branch / Git HEAD SHA**: `fix/full-stack-review-integration` (`82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`)
- **Gate**: **`CLEAN_DATABASE_BOOTSTRAP_GATE: PASS`**

---

## 1. Phân tích Nguyên nhân Gốc (`MIG-CLEAN-001`)

Khi kiểm thử triển khai từ database rỗng (`0` → latest), phát hiện **2 nguyên nhân lịch sử**:
1. **`20261104130000_AddVocabularySourceMetadata.Designer.cs` bị rỗng (`0 bytes`)** từ commit lịch sử `3578c71f`, làm EF Core bỏ qua migration `20261104130000_AddVocabularySourceMetadata` (nơi thêm cột `Homograph`) và gây lỗi SQL `207: Invalid column name 'Homograph'` tại migration `20261111173747_AddLessonVocabulariesAndNormalizedKeys`.
2. **SQL Server Error `1785` (multiple cascade paths)** tại `20261115170022_AddAiPersonalizationPhase3And4` (`FK_personalized_learning_paths_users_UserId` kết hợp `ON DELETE SET NULL` trước khi được forward migration `20261127053533_AlignForeignKeyNoActionDeleteBehaviors` chuyển sang `NO ACTION`). Theo nguyên tắc bất biến, không sửa code `Up`/`Down` của migration lịch sử đã áp dụng trên Dev/Test.

---

## 2. Phương án Khắc phục

1. Khôi phục metadata `[DbContext]` / `[Migration("20261104130000_AddVocabularySourceMetadata")]` và `BuildTargetModel` trong [20261104130000_AddVocabularySourceMetadata.Designer.cs](file:///d:/ZhongWenHub/Backend/src/Data/Persistence/Migrations/20261104130000_AddVocabularySourceMetadata.Designer.cs) (`51,441` bytes) — không thay đổi bất kỳ dữ liệu hay lịch sử migration nào trên Dev/Test.
2. Tạo script triển khai chuẩn [bootstrap-clean-db.ps1](file:///d:/ZhongWenHub/scripts/db/bootstrap-clean-db.ps1) sử dụng `dotnet ef dbcontext script` + `sqlcmd -I` (`QUOTED_IDENTIFIER ON`) và nạp đầy đủ 28 bản ghi vào `__EFMigrationsHistory` (có guard chặn chạy vào `ZhongWenHub_Dev`).

---

## 3. Bằng chứng Kiểm thử Hai Đường Triển khai

| Đường triển khai | Database cô lập | Kết quả | Bằng chứng |
|---|---|---|---|
| **Path A: Empty DB → Latest** | `ZhongWenHub_Clean_862e34be164142c98de752d74ec34207` | **PASS** | `bootstrap-clean-db.ps1` khởi tạo 28 migrations (`exit 0`); `dotnet ef database update` xác nhận `The database is already up to date`; `MigrationCount = 28`; `DBCC CHECKCONSTRAINTS WITH ALL_CONSTRAINTS` = 0 lỗi; đã drop DB tạm. |
| **Path B: Restore Existing Dev DB → Latest** | `ZhongWenHub_Clean_8903eca3813445238b9d9e724ede5241` | **PASS** | `RESTORE DATABASE` từ `D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak` (`8,081` pages, `2.916s`); `dotnet ef database update 20261127065829_AddSupportWorkspaceEntities` áp dụng sạch 3 migrations (`20261127012501`, `20261127053533`, `20261127065829`); đã drop DB tạm. |
| **EF Core Pending Model Changes** | `ApplicationDbContext` | **PASS** | `dotnet ef migrations has-pending-model-changes` → `No changes have been made to the model since the last migration.` |
