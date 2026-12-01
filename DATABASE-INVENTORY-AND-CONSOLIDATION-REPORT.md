# DATABASE-INVENTORY-AND-CONSOLIDATION-REPORT

- **Timestamp**: `2026-11-27T17:50:00+07:00`
- **Branch / Git HEAD SHA**: `fix/full-stack-review-integration` (`82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`)
- **SQL Server Instance**: `.\SQLEXPRESS` (`Express Edition (64-bit) 17.0.1155.3`, service `MSSQL$SQLEXPRESS` Running)

---

## 1. Kiểm kê Toàn bộ Database trên `.\SQLEXPRESS`

| Database | Mục đích | Migrations | Số bản ghi chính | Phân loại / Quyết định |
|---|---|---:|---|---|
| **`ZhongWenHub_Dev`** | **Database nghiệp vụ chính thức (Development)** | **28 / 28** | `users`: **40**, `courses`: **6**, `lessons`: **140**, `vocabularies`: **5,688**, `user_subscriptions`: **10**, `support_reports`: **0**, `teaching_classes`: **0** | **OFFICIAL_DEV_DB** — Giữ nguyên dữ liệu nghiệp vụ, bảo vệ bởi `DB-001` (`DatabaseSafetyGuard`). |
| **`ZhongWenHub_Test`** | Database kiểm thử tự động (Integration & E2E) | 33 (28 source + 5 legacy `20261120`–`20261123`) | `users`: 672, `courses`: 6, `lessons`: 140, `vocabularies`: 2,153, `support_reports`: 21, `teaching_classes`: 40, `user_subscriptions`: 15 | **TEST_DB_ONLY** — Chứa dữ liệu test tự động; **KHÔNG gộp** vào `ZhongWenHub_Dev`. |
| **`ZhongWenHub_FreshTest`** | Database test cũ từ `2026-11-23` | 26 | Chưa có `support_reports` (pre-`20261126`) | **LEGACY_TEST_DB** — Không dùng ở runtime; giữ nguyên không tự ý xóa. |
| `StudyAIDb`, `StudyAIDb_Clean_*`, `StudyAIDb_E2E` | Thuộc dự án khác (`Study_AI`) | — | — | **OUT_OF_SCOPE** — Không thao tác. |

---

## 2. Đối chiếu Cấu hình Kết nối & Tính Toàn vẹn Dữ liệu

- **Cấu hình**:
  - [appsettings.json](file:///d:/ZhongWenHub/Backend/src/Api/appsettings.json) & [appsettings.Development.json](file:///d:/ZhongWenHub/Backend/src/Api/appsettings.Development.json): `Server=.\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;`.
  - [appsettings.Testing.json](file:///d:/ZhongWenHub/Backend/src/Api/appsettings.Testing.json): `Server=.\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;`.
  - [launchSettings.json](file:///d:/ZhongWenHub/Backend/src/Api/Properties/launchSettings.json): `http`/`https`/`IIS Express` dùng `Development` (`ZhongWenHub_Dev`); `Testing` dùng `ZhongWenHub_Test`.
  - User Secrets: chỉ chứa `JwtSettings:Secret`, `Gemini:Model`, `Gemini:ApiKey` (không ghi đè `DefaultConnection`).
- **Kiểm tra dữ liệu mồ côi & ràng buộc trên `ZhongWenHub_Dev`**:
  - `orphan_user_roles`: **0**
  - `orphan_lessons_unit`: **0**
  - `orphan_subscriptions`: **0**
  - `DBCC CHECKCONSTRAINTS WITH ALL_CONSTRAINTS`: **0 vi phạm**.
- **Kết luận Hợp nhất**: Dữ liệu nghiệp vụ không bị phân tán ở nhiều database. Toàn bộ tài khoản Dev, 6 khóa học, 140 bài học HSK, 5,688 từ vựng và 10 gói dịch vụ đã nằm tập trung và đồng bộ schema 28/28 trên **`ZhongWenHub_Dev`**. Không cần gộp dữ liệu từ `ZhongWenHub_Test` hay `ZhongWenHub_FreshTest`.
