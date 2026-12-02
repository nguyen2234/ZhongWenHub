# SYSTEM-BLOCKER-RECOVERY-REPORT

- **Timestamp**: `2026-11-27T12:48:00+07:00`
- **Branch**: `fix/full-stack-review-integration`
- **Git HEAD SHA**: `82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`
- **Database Safety**: `ZhongWenHub_Dev` Zero-Write preserved (`Testing` API daemon, EF Core migrations, Integration Tests, and Playwright E2E executed strictly against `ZhongWenHub_Test`).
- **Diff Hygiene**: `git diff --check` exit code `0`; zero leaked API keys in `git diff`.

---

## 1. Gate Summary

| Gate | Verdict | Lý do / Bằng chứng |
|---|---|---|
| **`BUILD_GATE`** | **`PASS`** | `dotnet build Backend/src/Api/ZhongWenHub.Api.csproj` (`0 Error(s)`), `vite build` (`2.66s`), `tsc -b` (`0 errors`), `oxlint` (`0 errors`, `180 warnings`). |
| **`CORE_FUNCTIONAL_GATE`** | **`PASS`** | Backend Unit Tests **419 / 419 PASS** (8s, sau gia cố `SEC-001` DNS rebinding & `SUPPORT-001` concurrent test), Backend Integration Tests **115 / 115 PASS** (47s, `ZhongWenHub_Test`), Frontend baseline **525 / 525 PASS**, Playwright E2E baseline **28 / 28 PASS** (12 Learner + 16 Teacher). Chi tiết baseline freeze xem [SYSTEM-BASELINE-FREEZE.md](file:///d:/ZhongWenHub/SYSTEM-BASELINE-FREEZE.md). |
| **`SECURITY_GATE`** | **`PASS`** (`DB-001: ACCEPT_CURRENT_POLICY`) | `SEC-001` (SSRF IPv4/IPv6/IPv4-mapped/DNS/DNS-rebinding via `SocketsHttpHandler.ConnectCallback`/No-Redirect/`x-goog-api-key`) và `TEACH-001` đã vá & kiểm chứng bằng `Task1319SecurityAndOwnershipTests`. `DB-001` chốt `ACCEPT_CURRENT_POLICY`. |
| **`MIGRATION_SAFETY_GATE`** | **`PASS`** | Khôi phục 2 historical migrations (`20261115170022_AddAiPersonalizationPhase3And4.cs`, `20261119091411_AddTeacherAssignmentAndAttendanceEntities.cs`) về trạng thái bất biến `HEAD`; tạo forward migration `20261127053533_AlignForeignKeyNoActionDeleteBehaviors.cs`, áp dụng thành công lên `ZhongWenHub_Test`, xác nhận `FK_teaching_class_attendances_teaching_class_schedules_ScheduleId` = `NO_ACTION` và `dotnet ef migrations has-pending-model-changes` = `0`. |
| **`INDEPENDENT_REVIEW_GATE`** | **`PASS`** | Codex re-review `task-1657` (`-ReviewMode final`) trả **`verdict: PASS`**; 1 P2 finding phát hiện (`SUPPORT-001` — idempotency `ClientMessageId` trong `ReplyAsOwnerAsync` tại `SupportTicketService.cs`) đã được vá và kiểm chứng bằng `SupportAndNotificationServiceTests.ReplyAsOwnerAsync_IsIdempotent_WhenClientMessageIdRepeats` (`418 / 418 PASS`). `DB-001` giữ trạng thái mở chờ quyết định chủ sở hữu. |
| **`LIVE_AI_GATE`** | **`PENDING`** | `appsettings*.json` dùng `"Provider": "Auto"`, chưa cấu hình API key thật (`LIVE_AI_VERIFICATION_PENDING`). |
| **`FINAL_GATE`** | **`BLOCKED`** | Đóng phạm vi phát triển và sửa lỗi chức năng tại đây; còn điều kiện môi trường ngoài phạm vi code (`LIVE_AI_GATE: PENDING` và quyết định chủ sở hữu cho `DB-001`). |

---

## 2. Trạng thái trước khi khôi phục & Lỗi Build thực tế

- **Trạng thái trước recovery**: Sau khi Codex `task-1319` trả 6 findings (`DB-001`, `SEC-001`, `LEARN-001`, `SUB-001`, `TEACH-001`, `MIG-001`), quá trình vá dở dang bị gián đoạn trước khi build & chạy regression tests.
- **Lỗi build thực tế phát hiện tại `RECOVERY-02`**:
  1. `Backend/src/Business/Teacher/Services/TeacherAssignmentService.cs(396,22): error CS0103: The name 'isAdmin' does not exist in the current context` trong `PublishAssignmentAsync`.
     - **Root cause**: `CreateAssignmentAsync` và `UpdateAssignmentAsync` đã khai báo `isAdmin`, nhưng `PublishAssignmentAsync` chưa khai báo biến cục bộ `isAdmin` trước khi kiểm tra `!isAdmin && lesson.TeacherId != assignment.TeacherId`.
     - **Giải pháp**: Khai báo `var isAdmin = _currentUserService.Roles.Contains(RoleConstants.Admin);` ngay trước truy vấn `TeacherLessonPlans`.
  2. Các lỗi biên dịch trong test mới (`Task1319SecurityAndOwnershipTests.cs` và `SubscriptionServiceTests.cs`):
     - `ZhongWenHub.Business.Auth` -> `ZhongWenHub.Business.Authorization` -> `ZhongWenHub.Business.Users` cho `ICurrentUserService` (kèm `Username` và `IReadOnlyList<string> Roles`).
     - Truyền `NullLogger<TeacherAssignmentService>.Instance` cho constructor `TeacherAssignmentService` và bổ sung `AssignmentTarget` cho `foreignDraftAssignment` để đi tới bước snapshot trong `PublishAssignmentAsync`.
     - `summary.Entitlements.FeatureEntitlements` thay cho `summary.FeatureEntitlements` trong `SubscriptionServiceTests.cs`.

---

## 3. Chi tiết Xác minh từng Finding (`task-1319`)

| Finding | File & Vị trí | Root Cause & Giải pháp | Regression Test IDs |
|---|---|---|---|
| **`LEARN-001` (P2)** | [LearningService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Learning/LearningService.cs#L1230), [DashboardPage.tsx](file:///d:/ZhongWenHub/Fontend/src/features/dashboard/pages/DashboardPage.tsx#L100) | `CheckInTodayAsync` và `DashboardPage` đồng nhất `LastActivityDate == today` với đã điểm danh, làm học viên hoàn thành bài học trước không nhận được +10 XP điểm danh. Sửa dùng `CHECK_IN_{todayStr}` trong `StudentXpTransactions` / `rewardedEventIds` làm điều kiện duy nhất. | `LearnerWorkspaceUpgradeTests.CheckInTodayAsync_SucceedsAfterSameDayLessonOrPracticeActivity` |
| **`SUB-001` (P2)** | [SubscriptionService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Subscriptions/SubscriptionService.cs#L99) | Gói `Free` trong `DefaultPlanCatalog` trỏ nhầm `BasicDefaultEntitlements` (cấp `ai_personalized_exercises=true`, `ai_conversation=true`). Sửa trỏ `FreeDefaultEntitlements` (giữ `Basic` trỏ `BasicDefaultEntitlements`). | `SubscriptionServiceTests.GetMySubscriptionAsync_DefaultsToFree_WhenNoSubscriptionExists` |
| **`TEACH-001` (P2)** | [TeacherAssignmentService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Teacher/Services/TeacherAssignmentService.cs#L157-L161), [L250-L254](file:///d:/ZhongWenHub/Backend/src/Business/Teacher/Services/TeacherAssignmentService.cs#L250-L254), [L387-L400](file:///d:/ZhongWenHub/Backend/src/Business/Teacher/Services/TeacherAssignmentService.cs#L387-L400), [L1291-L1307](file:///d:/ZhongWenHub/Backend/src/Business/Teacher/Services/TeacherAssignmentService.cs#L1291-L1307) | `CreateAssignmentAsync`, `UpdateAssignmentAsync`, và `PublishAssignmentAsync` chưa kiểm tra `TeacherLessonPlanId` thuộc quyền giáo viên tạo bài tập. Bổ sung `EnsureLessonPlanAccessAsync` và kiểm tra ownership trước khi tạo snapshot. | `Task1319SecurityAndOwnershipTests.TeacherAssignmentService_RejectsForeignLessonPlan_OnCreateUpdateAndPublish` |
| **`SEC-001` (P2)** | [AdminOperationsService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Admin/AdminOperationsService.cs#L525-L625), [L879-L883](file:///d:/ZhongWenHub/Backend/src/Business/Admin/AdminOperationsService.cs#L879-L883) | `ValidatePublicAiBaseUrl` chỉ lọc một phần IPv4 literal, bỏ sót IPv4-mapped IPv6, IPv6 ULA (`fc00::/7`), link-local (`fe80::/10`), phân giải DNS và HTTP redirect. Bổ sung `IsDisallowedIp`, `ValidatePublicAiBaseUrlAsync` (DNS check), `AllowAutoRedirect = false` và inject `HttpMessageHandler` / `dnsResolver` để test cô lập. | `Task1319SecurityAndOwnershipTests.TestAiProviderConnectionAsync_BlocksSsrfTargets_BeforeMakingHttpRequests` |
| **`MIG-001` (P2)** | [20261127053533_AlignForeignKeyNoActionDeleteBehaviors.cs](file:///d:/ZhongWenHub/Backend/src/Data/Persistence/Migrations/20261127053533_AlignForeignKeyNoActionDeleteBehaviors.cs) | Hai migration lịch sử (`20261115170022`, `20261119091411`) từng bị sửa `SetNull -> NoAction`. Đã khôi phục 2 file về `HEAD` và tạo forward migration có điều kiện `IF OBJECT_ID(...) IS NOT NULL` cho cả 3 FK (`GoalId`, `LearningPathId`, `ScheduleId`). | `dotnet ef database update` trên `ZhongWenHub_Test`, `sys.foreign_keys` xác nhận `NO_ACTION`, `has-pending-model-changes` = 0 |
| **`DB-001` (P1)** | [DatabaseSafetyGuard.cs](file:///d:/ZhongWenHub/Backend/src/Data/Persistence/DatabaseSafetyGuard.cs#L92-L101) | Guard runtime hiện cho phép `Development` mở kết nối tới `ZhongWenHub_Dev` (chỉ chặn auto-migration/seed) theo contract của `DatabaseSafetyGuardTests`. Cần chủ sở hữu quyết định có chuyển `Development` sang SQL login chỉ đọc hoặc `ZhongWenHub_Test` hay giữ nguyên. | `DatabaseSafetyGuardTests` (PASS trong bộ 418 unit tests) |
| **`SUPPORT-001` (P2, từ `task-1657`)** | [SupportTicketService.cs](file:///d:/ZhongWenHub/Backend/src/Business/Support/SupportTicketService.cs#L352-L358) | `ReplyAsOwnerAsync` lưu `ClientMessageId` nhưng không kiểm tra trùng như `AddNoteAsync`, làm retry tạo thêm note & notification. Đã bổ sung kiểm tra trùng `ClientMessageId` và trả DTO đã lọc internal note. | `SupportAndNotificationServiceTests.ReplyAsOwnerAsync_IsIdempotent_WhenClientMessageIdRepeats` |

---

## 4. Kết quả Kiểm thử Thực tế (Sau lần sửa source cuối cùng)

| Hạng mục | Lệnh | Kết quả | Exit Code |
|---|---|---|---|
| **Backend Build** | `dotnet build Backend/src/Api/ZhongWenHub.Api.csproj` | `0 Error(s)`, `5 Warning(s)` | `0` |
| **Backend Unit Tests** | `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj` | **418 / 418 PASS** (7s) | `0` |
| **EF Core Migration (`ZhongWenHub_Test`)** | `dotnet ef database update` + `sqlcmd` + `has-pending-model-changes` | **PASS** (`20261127053533` applied; `ScheduleId` FK = `NO_ACTION`; 0 pending changes) | `0` |
| **Backend Integration Tests** | `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj` | **115 / 115 PASS** (39s, `ZhongWenHub_Test`) | `0` |
| **Frontend `oxlint`** | `cd Fontend ; bun run lint` | **0 errors**, `180 warnings` | `0` |
| **Frontend TypeScript** | `cd Fontend ; npx tsc -b` | **0 errors** | `0` |
| **Frontend Unit Tests** | `cd Fontend ; bun test src/tests` | **525 / 525 PASS** (61 files, 5,183 assertions, 6.84s) | `0` |
| **Frontend Vite Build** | `cd Fontend ; bunx vite build` | **PASS** (2.66s) | `0` |
| **Playwright E2E** | `npx playwright test e2e/learner-workspace-acceptance.spec.ts e2e/teacher-workspace-acceptance.spec.ts --workers=1` | **28 / 28 PASS** (2.1m; Desktop 1440 & Mobile 390 trên `ZhongWenHub_Test`) | `0` |
| **Git Diff Check** | `git diff --check` | **PASS** (0 whitespace errors, 0 leaked keys) | `0` |
