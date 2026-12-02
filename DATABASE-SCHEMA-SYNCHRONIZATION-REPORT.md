# DATABASE-SCHEMA-SYNCHRONIZATION-REPORT

- **Timestamp**: `2026-11-27T16:35:00+07:00`
- **Branch / Git HEAD SHA**: `fix/full-stack-review-integration` (`82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`)
- **Database Safety Policy (`DB-001`)**: `ACCEPT_CURRENT_POLICY` được giữ nguyên — không bật auto-migration/auto-seed trên `ZhongWenHub_Dev`, không chạy automated tests trên `ZhongWenHub_Dev`.
  - `DEV_APPROVED_MIGRATION`: **`APPLIED`**
  - `DEV_UNAUTHORIZED_WRITES`: **`ZERO`**
  - `DEV_DATA_PRESERVATION`: **`VERIFIED`**

---

## 1. Gate Summary

| Gate | Verdict | Lý do / Bằng chứng |
|---|---|---|
| **`MODEL_SNAPSHOT_GATE`** | **`PASS`** | `dotnet ef migrations has-pending-model-changes` = **0 pending changes**; 28 migration source khớp hoàn toàn `ApplicationDbContextModelSnapshot`. |
| **`TEST_DATABASE_SCHEMA_GATE`** | **`PASS`** | `ZhongWenHub_Test` đồng bộ đủ 28/28 migration source (cộng 5 legacy rows `20261120`–`20261123`), Integration Tests **116 / 116 PASS** & Playwright E2E **36 / 36 PASS**. |
| **`DEV_DATABASE_SCHEMA_GATE`** | **`PASS`** | `ZhongWenHub_Dev` đã áp dụng đủ **28 / 28** migration source (`20261127012501`, `20261127053533`, `20261127065829`); 6 bảng mới, 34 cột mới, indexes, FKs (`NO_ACTION`) và `DBCC CHECKCONSTRAINTS WITH ALL_CONSTRAINTS` đều hợp lệ. |
| **`DATABASE_MIGRATION_APPROVAL`** | **`APPROVED`** | Chủ sở hữu phê duyệt thực thi có giới hạn `DB-SYNC-06`..`DB-SYNC-08` cho 3 migration đã audit. |
| **`DEV_DATA_PRESERVATION_GATE`** | **`PASS`** | `users` (`40`), `lessons` (`140`), `vocabularies` (`5,688`), `user_subscriptions` (`10`) bảo toàn nguyên vẹn trước và sau migration; `support_audit_logs` = `0` sau smoke test đọc. |
| **`RUNTIME_SMOKE_TEST_GATE`** | **`PASS`** | Chạy Backend ở môi trường `Development` (`ZhongWenHub_Dev`): Student, Teacher, Support và Admin read-only GET endpoints trả `200 OK` (hoặc `204` khi chưa có learning path); **0 lỗi SQL `207` / `208`** trong log API. |
| **`DATABASE_SYNCHRONIZATION_GATE`** | **`PASS`** | Toàn bộ kiểm tra đồng bộ schema Dev & Test và Full Regression Gate đều đạt. |
| **`SYSTEM_FINAL_GATE`** | **`BLOCKED`** | Giữ nguyên trạng thái `BLOCKED` do `LIVE_AI_GATE: PENDING` (chưa cấu hình API key thật để chạy Live AI Verification). |

---

## 2. Nguyên nhân lỗi diễn tập trước đó & Diễn tập Khôi phục Cô lập

- **Nguyên nhân lỗi diễn tập từ `0` trên `ZhongWenHub_Clean_{GUID}`**: Migration lịch sử `20261111173747_AddLessonVocabulariesAndNormalizedKeys` tham chiếu cột `Homograph` trong câu lệnh SQL thô khi chạy từ database rỗng (`0`), trong khi `ZhongWenHub_Dev` và `ZhongWenHub_Test` đã đi qua mốc lịch sử này từ trước.
- **Diễn tập chính xác theo trạng thái `ZhongWenHub_Dev` (Pre-Migration Rehearsal)**:
  - Khôi phục bản backup `D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak` vào database cô lập `ZhongWenHub_Clean_8903eca3813445238b9d9e724ede5241` (`RESTORE DATABASE` thành công `8,081` pages trong `2.916s`).
  - Thực thi `dotnet ef database update 20261127065829_AddSupportWorkspaceEntities` trên `ZhongWenHub_Clean_8903eca3813445238b9d9e724ede5241` → áp dụng thành công đúng 3 migration (`20261127012501`, `20261127053533`, `20261127065829`), `Done.`, exit code `0`, sau đó drop database cô lập.

---

## 3. Backup & Migration Thực tế trên `ZhongWenHub_Dev` (`DB-SYNC-06`)

- **SQL Server**: `Express Edition (64-bit) 17.0.1155.3` (`.\SQLEXPRESS`).
- **Backup Path**: `D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak`
  - Lệnh: `BACKUP DATABASE [ZhongWenHub_Dev] TO DISK = N'D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak' WITH COPY_ONLY, CHECKSUM, NOFORMAT, NOINIT` (`8,081` pages, `0.484s`).
  - Xác minh: `RESTORE VERIFYONLY FROM DISK = N'D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak' WITH CHECKSUM` → **`The backup set on file 1 is valid.`** + đã thử `RESTORE DATABASE` thành công sang `ZhongWenHub_Clean_{GUID}`.
- **3 Migration thực tế được áp dụng lên `ZhongWenHub_Dev`**:
  1. `20261127012501_AddTeacherWorkspaceUpgrades`
  2. `20261127053533_AlignForeignKeyNoActionDeleteBehaviors`
  3. `20261127065829_AddSupportWorkspaceEntities`
- **Migration History trước & sau**:
  - Trước: `25` rows (đến `20261126235008_AddSystemSettingsAndPackageEnrollments`).
  - Sau: `28` rows (đủ `28/28` migration source).

---

## 4. Post-Migration Schema & Data Preservation Verification

- **6 bảng mới xác nhận trên `ZhongWenHub_Dev`**: `teacher_lesson_plans`, `teacher_lesson_snapshots`, `teacher_student_notes`, `support_audit_logs`, `support_knowledge_articles`, `support_response_templates`.
- **34 cột mới xác nhận trên `ZhongWenHub_Dev`**: `teaching_class_schedules` (`8`), `teaching_assignments` (`5`), `student_assignment_submissions` (`4`), `support_reports` (`17`).
- **Foreign Keys & Indexes**: 3 FK trong `20261127053533` đều là `NO_ACTION`; các index mới (bao gồm unique index `idx_support_kb_slug`) đều tồn tại; `DBCC CHECKCONSTRAINTS WITH ALL_CONSTRAINTS` hoàn tất không lỗi; EF Core pending model changes = `0`.
- **Đối chiếu dữ liệu trước & sau migration**:

| Bảng | Trước Migration | Sau Migration | Sau Smoke Test |
|---|---:|---:|---:|
| `users` | 40 | 40 | 40 |
| `lessons` | 140 | 140 | 140 |
| `vocabularies` | 5,688 | 5,688 | 5,688 |
| `user_subscriptions` | 10 | 10 | 10 |
| `support_audit_logs` | — | 0 | 0 |

---

## 5. Runtime Smoke Test (`Development` → `ZhongWenHub_Dev`)

Xác minh `/api/v1/system/database-environment` trả `{"databaseName":"ZhongWenHub_Dev","isTestDatabase":false,"environment":"Development"}` và thực hiện GET read-only:
- **Student**: `/api/v1/learning/me` (`200`), `/api/v1/learning/me/hsk-progress` (`200`), `/api/v1/content/lessons?pageSize=5` (`200`), `/api/v1/learning-path/current` (`204`), `/api/v1/student/calendar` (`200`), `/api/v1/student/homework` (`200`).
- **Teacher**: `/api/v1/teacher/dashboard` (`200`), `/api/v1/teacher/classes` (`200`), `/api/v1/teacher/calendar` (`200`), `/api/v1/teacher/lessons` (`200`).
- **Support**: `/api/v1/support/tickets/metrics` (`200`), `/api/v1/support/tickets/query` (`200`), `/api/v1/support/inbox` (`200`), `/api/v1/support/knowledge-base` (`200`), `/api/v1/support/templates` (`200`), `/api/v1/support/analytics` (`200`), `/api/v1/support/users?q=nguyen` (`200`).
- **Admin**: `/api/v1/admin/dashboard/stats` (`200`), `/api/v1/admin/users?page=1&pageSize=5` (`200`), `/api/v1/support/tickets` (`200`).
- **Log Backend API**: **0** ngoại lệ `SqlException`, **0** lỗi `207` / `208`.

---

## 6. Full Regression Gate (`ZhongWenHub_Test`)

| Hạng mục | Kết quả | Exit Code |
|---|---|---|
| **Backend Build** (`ZhongWenHub.Api.csproj`) | `0 Warning(s)`, `0 Error(s)` | `0` |
| **Backend Unit Tests** (`ZhongWenHub.UnitTests`) | **427 / 427 PASS** (9s) | `0` |
| **Backend Integration Tests** (`ZhongWenHub.IntegrationTests`, `ZhongWenHub_Test`) | **116 / 116 PASS** (46s) | `0` |
| **EF Core Pending Model Changes** | **0 pending changes** | `0` |
| **Git Diff Check** | `git diff --check` PASS | `0` |
| **Frontend `oxlint`** | `0 errors`, `189 warnings` | `0` |
| **Frontend `tsc -b`** | `0 errors` | `0` |
| **Frontend Unit Tests** (`bun test src/tests`) | **525 / 525 PASS** (61 files, 5,229 assertions, 6.70s) | `0` |
| **Frontend `vite build`** | **PASS** (2.45s) | `0` |
| **Playwright E2E** (`ZhongWenHub_Test`, Desktop 1440 & Mobile 390) | **36 / 36 PASS** (`support-workspace-acceptance` 8/8, `learner-workspace-acceptance` 12/12, `teacher-workspace-acceptance` + Admin regression 16/16, 2.8m) | `0` |
