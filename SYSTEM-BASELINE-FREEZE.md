# SYSTEM-BASELINE-FREEZE

- **Timestamp**: `2026-11-27T13:35:00+07:00`
- **Branch**: `fix/full-stack-review-integration`
- **Git HEAD SHA**: `82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`
- **Working Tree Fingerprint**: `215` uncommitted/untracked entries preserved cleanly (no auto-commit, push, or reset; `git diff --check` exit `0`).

---

## Freeze Declarations

```text
DB-001: ACCEPT_CURRENT_POLICY
TEACHER_DEVELOPMENT_SCOPE: FROZEN
LEARNER_DEVELOPMENT_SCOPE: FROZEN
SYSTEM_INTEGRATION_REQUIRED: TRUE
READY_FOR_NEXT_ROLE_DEVELOPMENT: TRUE
FINAL_GATE: BLOCKED
```

> **Lý do `FINAL_GATE: BLOCKED`**: Toàn bộ chức năng Teacher & Learner Workspace đã đóng băng ổn định ở mức code và kiểm thử cô lập, nhưng vẫn còn điều kiện nghiệm thu ngoài giai đoạn phát triển tính năng: `LIVE_AI_GATE: PENDING` (chưa cấu hình API key thật) và giai đoạn **System Integration** toàn hệ thống (sau khi hoàn thành các role tiếp theo).

---

## 1. Quyết định `DB-001` (`ACCEPT_CURRENT_POLICY`)

Chính sách hiện tại của [DatabaseSafetyGuard.cs](file:///d:/ZhongWenHub/Backend/src/Data/Persistence/DatabaseSafetyGuard.cs) được giữ nguyên và xác minh đáp ứng đầy đủ yêu cầu an toàn:
- **`Development` runtime thủ công**: Cho phép kết nối `ZhongWenHub_Dev` khi chạy thủ công.
- **Chặn mọi thao tác ghi tự động lên `ZhongWenHub_Dev`**:
  - `AssertSafeForAutoMigrationOrSeed` chặn auto-migration/seed lên `ZhongWenHub_Dev` trong mọi môi trường.
  - `AssertSafeToDropTestDatabase` chỉ cho phép drop `ZhongWenHub_Clean_{GUID}`.
  - Integration Tests (`CustomWebApplicationFactory`) và Playwright E2E (`e2e-database-guard.ts`) chỉ chạy trên `ZhongWenHub_Test`.
  - Xác minh qua `DatabaseSafetyGuardTests` (PASS trong bộ 419/419 Unit Tests).

---

## 2. Security Closure (`SEC-001`)

Kiểm tra & gia cố triệt để `TestAiProviderConnectionAsync` trong [AdminOperationsService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Admin/AdminOperationsService.cs):
- **URL & IPv4/IPv6 filtering**: Chặn `http/https` ngoài chuẩn, `localhost`, `*.local`, `*.internal`, loopback, IPv4 private/CGNAT/link-local/metadata/reserved, IPv4-mapped IPv6 (`::ffff:...`), IPv6 ULA (`fc00::/7`), link-local (`fe80::/10`), site-local, multicast.
- **DNS Resolution & DNS Rebinding**: Kiểm tra DNS trước khi gọi và ghim IP hợp lệ qua `SocketsHttpHandler.ConnectCallback` (`CreatePinnedPublicHttpHandler`) — tái kiểm tra `IsDisallowedIp` trên địa chỉ IP thực tế trước `Socket.ConnectAsync`.
- **Redirect**: `AllowAutoRedirect = false`.
- **API Key Leakage**: Chuyển Gemini API key từ query string (`?key=...`) sang header `x-goog-api-key`, đồng thời sanitize `HttpRequestException.Message` trước khi trả về client.
- **Kiểm chứng (môi trường kiểm soát, không gọi nội bộ thật)**: `Task1319SecurityAndOwnershipTests.TestAiProviderConnectionAsync_BlocksSsrfTargets_BeforeMakingHttpRequests` & `TestAiProviderConnectionAsync_BlocksDnsRebinding_AndNeverLeaksGeminiApiKey` (**PASS**).

---

## 3. `SUPPORT-001` Closure

Xác minh `ReplyAsOwnerAsync` trong [SupportTicketService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Support/SupportTicketService.cs#L322-L396):
- **Concurrency & Idempotency**: `TicketLocks` (`SemaphoreSlim(1, 1)`) tuần tự hóa theo `ticketId`; kiểm tra trùng `dto.ClientMessageId` trước khi ghi note/activity hay gửi thông báo `SUPPORT`.
- **Visibility**: Trả về `Notes` đã lọc `!n.IsInternal`.
- **Kiểm chứng**: `SupportAndNotificationServiceTests.ReplyAsOwnerAsync_IsIdempotent_WhenClientMessageIdRepeats` (kiểm thử cả retry tuần tự và 3 request đồng thời — **PASS**).

---

## 4. Migration Management & Trạng thái Đồng bộ `ZhongWenHub_Dev`

- **Trạng thái `ZhongWenHub_Test`**: Đã áp dụng đầy đủ 28/28 migration source (cộng 5 legacy rows `20261120`–`20261123`), EF Core pending model changes = **`0`**.
- **Trạng thái `ZhongWenHub_Dev` (Cập nhật `2026-11-27T16:35:00+07:00` sau phê duyệt `DB-SYNC-06`)**: Đã sao lưu (`D:\Backups\ZhongWenHub_Dev_PreSync_20261127_162442.bak`, `COPY_ONLY` + `CHECKSUM`) và áp dụng 3 migration được duyệt (`20261127012501_AddTeacherWorkspaceUpgrades`, `20261127053533_AlignForeignKeyNoActionDeleteBehaviors`, `20261127065829_AddSupportWorkspaceEntities`) → đủ **28 / 28** migration source, dữ liệu bảo toàn nguyên vẹn (`users=40`, `lessons=140`, `vocabularies=5688`, `user_subscriptions=10`), chính sách `DB-001` (`ACCEPT_CURRENT_POLICY`) tiếp tục được giữ nguyên. Các migration lịch sử (`20261115170022`, `20261119091411`) giữ nguyên trạng thái bất biến.

### Hướng dẫn Migration Thủ công cho Chủ sở hữu (khi phê duyệt lên `ZhongWenHub_Dev`)
1. **Backup**:
   ```sql
   BACKUP DATABASE [ZhongWenHub_Dev] TO DISK = N'D:\Backups\ZhongWenHub_Dev_PreTeacherLearnerFreeze.bak' WITH INIT, COMPRESSION;
   ```
2. **Preflight Check**:
   ```powershell
   dotnet ef migrations list --project Backend/src/Data --startup-project Backend/src/Api --no-build --connection "Server=.\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;"
   ```
3. **Sinh & Review SQL Idempotent Script (khuyến nghị trước khi chạy)**:
   ```powershell
   dotnet ef migrations script 20261126235008_AddSystemSettingsAndPackageEnrollments --idempotent --project Backend/src/Data --startup-project Backend/src/Api --no-build -o migration-dev-preview.sql
   ```
4. **Áp dụng hoặc Rollback**:
   - Áp dụng từ file `.sql` đã kiểm tra trên SSMS/sqlcmd.
   - Nếu cần khôi phục: `RESTORE DATABASE [ZhongWenHub_Dev] FROM DISK = N'D:\Backups\ZhongWenHub_Dev_PreTeacherLearnerFreeze.bak' WITH REPLACE;` (hoặc revert từng migration bằng `dotnet ef database update 20261126235008_AddSystemSettingsAndPackageEnrollments ...`).

---

## 5. Baseline Verification Matrix

| Nhóm kiểm thử | Trạng thái | Thời điểm chạy so với lần sửa cuối | Kết quả |
|---|---|---|---|
| **Backend Build** (`ZhongWenHub.Api.csproj`) | **Chạy lại sau sửa cuối** | Sau sửa `AdminOperationsService.cs` (`ConnectCallback` + `x-goog-api-key`) | **0 Error(s)** (exit `0`) |
| **Backend Unit Tests** (`ZhongWenHub.UnitTests`) | **Chạy lại sau sửa cuối** | Sau sửa cuối (`AdminOperationsService.cs` + tests) | **419 / 419 PASS** (8s) |
| **Backend Integration Tests** (`ZhongWenHub_Test`) | **Chạy lại sau sửa cuối** | Sau sửa cuối (`AdminOperationsService.cs` + tests) | **115 / 115 PASS** (47s) |
| **EF Core Pending Changes** | **Chạy lại sau sửa cuối** | Sau sửa cuối | **0 pending changes** |
| **Frontend `oxlint`** | Baseline trước đó (không đổi FE) | Sau lần sửa FE cuối (`DashboardPage.tsx`) | **0 errors**, `180 warnings` |
| **Frontend `tsc -b`** | Baseline trước đó (không đổi FE) | Sau lần sửa FE cuối | **0 errors** |
| **Frontend Unit Tests** (`bun test src/tests`) | Baseline trước đó (không đổi FE) | Sau lần sửa FE cuối | **525 / 525 PASS** (61 files) |
| **Frontend `vite build`** | Baseline trước đó (không đổi FE) | Sau lần sửa FE cuối | **PASS** (2.66s) |
| **Playwright E2E** (`ZhongWenHub_Test`) | Baseline trước đó (không đổi FE/API hợp đồng E2E) | Sau sửa `LEARN-001`, `SUB-001`, `TEACH-001`, `MIG-001` | **28 / 28 PASS** (12 Learner + 16 Teacher, Desktop 1440 & Mobile 390) |

---

## 6. Tổng hợp Independent Review Scope (Teacher & Learner)

| Scope / Task | Verdict | Trạng thái xử lý |
|---|---|---|
| `TeachingPackageService.cs` (`task-1288`, `task-1318`) | **PASS** | `TP-001`, `TP-002` đã vá & pass unit + integration tests. |
| Security, Migrations, Subscriptions, Learning, Teacher Assignment (`task-1319` -> `task-1657`) | **PASS** (`task-1657`) | `LEARN-001`, `SUB-001`, `TEACH-001`, `SEC-001`, `MIG-001`, `SUPPORT-001` đã vá & pass 419/419 unit tests; `DB-001` chốt `ACCEPT_CURRENT_POLICY`. Phần gia cố thêm `ConnectCallback` + `x-goog-api-key` trong `AdminOperationsService.cs` sau `task-1657` đã kiểm chứng qua Unit Test mới (`TestAiProviderConnectionAsync_BlocksDnsRebinding_AndNeverLeaksGeminiApiKey`), đưa vào danh sách delta check ở System Integration. |
| Các finding cũ ngoài phạm vi Learner (`IR-002`/`ZWH-002` Gemini dynamic config, `ZWH-003` Teacher grading `customScore`, `ZWH-005` Teacher calendar move) | **Ghi nhận** | Đưa vào checklist kiểm thử/rà soát ở giai đoạn **System Integration** (cùng với **Live AI Verification**). |

---

## 7. Live AI & Danh sách Kiểm thử Giai đoạn System Integration

- **Live AI**: Giữ `LIVE_AI_VERIFICATION_PENDING` (không hardcode API key, không dùng mock để kết luận Live AI PASS).
- **Nhiệm vụ bắt buộc ở giai đoạn System Integration (sau khi hoàn thành các role còn lại, trước bảo vệ đồ án)**:
  1. Live AI Verification với Provider key thật (AI Tutor, AI Exercise Personalization, AI Speaking Room, AI Lesson/Assignment Generation, Admin AI Test Connection).
  2. Kiểm thử tích hợp liên role (Student ↔ Teacher ↔ Content Manager ↔ Support ↔ Admin).
  3. Rà soát các hạng mục delta còn lại (`IR-002`/`ZWH-002`, `ZWH-003`, `ZWH-005`, delta `AdminOperationsService.CreatePinnedPublicHttpHandler`).
  4. Phê duyệt và thực thi migration thủ công lên `ZhongWenHub_Dev` (nếu triển khai trên Dev).
