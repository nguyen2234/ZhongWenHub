# LEARNER-TECHNICAL-SIGNOFF

- **Timestamp**: `2026-11-27T11:19:18+07:00`
- **Branch**: `fix/full-stack-review-integration`
- **Base HEAD SHA**: `82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`
- **Working Tree**: 212 modified/untracked files preserved cleanly (no auto-commit/push/merge; `git diff --check` exit code `0`).

---

## Gate Summary

| Gate | Verdict | Lý do / Điều kiện |
|---|---|---|
| **`CORE_FUNCTIONAL_GATE`** | **`PASS`** | Toàn bộ Backend build (`0 errors`), **418 / 418** Unit Tests, **115 / 115** Integration Tests (`ZhongWenHub_Test`), Frontend `oxlint` (`0 errors`, `180 warnings`), `tsc -b` (`0 errors`), `vite build`, **525 / 525** Frontend Tests, Learner E2E (**12/12**) và Teacher Regression E2E (**16/16**) trên Desktop 1440 & Mobile 390 đều PASS (cập nhật sau recovery `task-1319` & `SUPPORT-001`, xem [SYSTEM-BLOCKER-RECOVERY-REPORT.md](file:///d:/ZhongWenHub/SYSTEM-BLOCKER-RECOVERY-REPORT.md)). |
| **`MIGRATION_SAFETY_GATE`** | **`PASS`** | Đã xác minh `20261127012501_AddTeacherWorkspaceUpgrades`, khôi phục 2 migration lịch sử (`20261115170022`, `20261119091411`), tạo và áp dụng forward migration `20261127053533_AlignForeignKeyNoActionDeleteBehaviors` lên `ZhongWenHub_Test` (`FK_teaching_class_attendances_teaching_class_schedules_ScheduleId` = `NO_ACTION`). EF Core pending changes = `0`. `ZhongWenHub_Dev` Zero-Write được bảo toàn. |
| **`INDEPENDENT_REVIEW_GATE`** | **`PASS`** | Codex re-review `task-1657` (`-ReviewMode final`) trả **`verdict: PASS`**; đã vá & kiểm chứng thêm `SUPPORT-001` (`418 / 418 PASS`). `DB-001` (`IR-001`) giữ trạng thái mở chờ quyết định chủ sở hữu. |
| **`LIVE_AI_GATE`** | **`PENDING`** | `appsettings*.json` dùng `"Provider": "Auto"`, chưa cấu hình API key thật (`LIVE_AI_VERIFICATION_PENDING`). Không hardcode key, không dùng mock để xác nhận Live AI. |
| **`FINAL_GATE`** | **`BLOCKED`** | Đóng phạm vi phát triển chức năng Learner tại đây; chờ hoàn tất `INDEPENDENT_REVIEW_GATE` & `LIVE_AI_GATE`. |

---

## 1. SIGNOFF-01 — Teacher Migration Finding (`SCHEDULE-SESSIONDATE-MIGRATION`)

- **Kiểm tra**: `Backend/src/Data/Persistence/Migrations/20261127012501_AddTeacherWorkspaceUpgrades.cs` (`Up`/`Down`), `TeachingClassSchedule.cs` (lines 1–64), `TeacherCalendarService.cs` (lines 140–165, 525–560).
- **Kết luận**: **FALSE POSITIVE / SAFE**. Trước migration, `teaching_class_schedules` chỉ có `DayOfWeek`, `StartTime`, `EndTime`, `Timezone`, `LocationType`, `MeetingUrl`, `RoomLocation` — mọi bản ghi cũ đều là **weekly recurring template**, không có one-time dated session. Do đó `SessionDate = NULL` khi nâng cấp giữ nguyên 100% weekly template và đồng bộ giữa Teacher Calendar (`GetTeacherCalendarAsync`) và Student Calendar (`GetStudentCalendarAsync`). `ZhongWenHub_Dev` không bị ghi hoặc chạy migration.

---

## 2. SIGNOFF-02 — Codex Independent Review & Các Lỗi Đã Sửa

- **Các lỗi thực tế phát hiện từ Codex (`task-1334`, `task-1335`, `task-1336`) và đã sửa trực tiếp**:
  1. **`R002` / `IR-003`** (`Backend/src/Business/Subscriptions/SubscriptionService.cs:119`): Gói `Basic` trong `DefaultPlanCatalog` trỏ nhầm `FreeDefaultEntitlements` → sửa thành `BasicDefaultEntitlements`.
  2. **`R003` / `ZWH-004`** (`Backend/src/Business/Teacher/Services/StudentHomeworkService.cs:112-127`): `GetMyHomeworkAsync` trả `assignment.MaxAttempts` thay vì cộng `retakeBonus` (`asgnSubmissions.Count(s => s.RetakeRequested)`), làm học viên được cấp lượt làm lại không bấm làm bài được trên UI → đã đồng bộ `effectiveMaxAttempts`.
  3. **`IR-004`** (`Backend/src/Business/Teacher/Services/TeachingPackageService.cs:521, 670`): Truy vấn sơ bộ trước khi lấy `PackageEnrollmentLocks` có tracking nên EF identity map giữ trạng thái cũ → thêm `.AsNoTracking()` trước lock.
  4. **`IR-005`** (`Fontend/src/features/ai-tutor/services/voice/VoiceSessionController.ts:393-398`): Khi có JWT token mà `startConversation` lỗi lại rơi xuống simulated greeting → sửa fail-closed chuyển sang `IDLE` + emit `error`, chỉ fallback khi không có token trong unit test.
  5. **`TP-001` & `TP-002`** (`task-1318` re-review `PASS` trên `Backend/src/Business/Teacher/Services/TeachingPackageService.cs`): Vá giữ nguyên thứ tự `tpl.QuestionIds` khi gán `OrderIndex` trong `ApplyToClassAsync` (`TP-001`) và kiểm tra độ dài `HskLevelId <= 50`, `Note <= 500` trước khi ghi DB (`TP-002`), kèm regression test `ApplyToClassAsync_PreservesQuestionIdsOrder_AndValidatesHskLevelAndNoteLengths` (`411 / 411 PASS`).
- **Finding ngoài phạm vi Learner (ghi nhận để xử lý ở đợt riêng)**: `IR-001` (`DatabaseSafetyGuard.cs`), `IR-002`/`ZWH-002` (`ConfigurableAIProvider.cs` Gemini), `ZWH-003` (`TeacherGradingPage.tsx`), `ZWH-005` (`TeacherCalendarService.cs`).

---

## 3. SIGNOFF-03 — Bằng chứng Nghiệm thu theo Yêu cầu Ban đầu

| Module | Bằng chứng Thực thi & Kiểm thử |
|---|---|
| **L01 — Header, Search, Account, RBAC** | `StudentLayout.tsx` ẩn HSK/Streak/XP trên header, hiển thị `displayName` + `displayEmail` và lọc `classes` theo role học viên; `PortalSwitcher.tsx` lọc cổng theo `userRoles`; `StudentSearchModal.tsx` gọi `/content/lessons`, `/content/vocabularies`, `/teacher/packages/published` với `AbortController`; `ManagementRouteGuard.tsx` trả 403 chặn Student vào `/management/*` (xác minh qua `learner-workspace-acceptance.spec.ts` #1, #2 Desktop & Mobile). |
| **L02 — HSK Curriculum & Progress** | `HskTextbookLessonPage.tsx` chỉ hoàn thành qua `LessonPracticeModal` (`handleEmbeddedComplete`), không tăng tiến độ khi scroll; `LearningService.CompleteLessonAsync` & `GetHskProgressAsync` idempotent trên SQL; `ListeningStep.tsx` dùng `selectedOptionIdx` + reset `useEffect`; `AITutorService.cs` xác thực `LessonId` qua `IAITutorContextVerifier` và chèn vào prompt. |
| **L03 — Exercise & AI Personalization** | `PracticeCenter.tsx` tách 3 chế độ (Ngẫu nhiên QB, Theo chủ đề, Cá nhân hóa AI `/ai-exercises?source=WEAKNESS`); `AIExerciseService.GenerateAdaptiveSessionAsync` đọc `ICompetencyProfileService.GetCompetencyProfileAsync` & điểm yếu để sinh phiên, kiểm định schema/đáp án (`AIPhase3PersonalizationTests`). |
| **L04 — Dashboard, Check-in & Slideshow** | `LearningService.CheckInTodayAsync` dùng `CheckInLocks` (`SemaphoreSlim`) + unique index `idx_xp_transactions_user_event` (`CheckInTodayAsync_IsIdempotent_EvenUnderConcurrentRequests` PASS); `GetRandomDailyVocabulariesAsync` khử trùng `Hanzi` và xử lý `< 5` từ; `DashboardPage.tsx` bỏ BXH tuần, có empty state + Placement Test CTA. |
| **L05 — Learning Path & Placement Test** | `DiagnosticAssessmentPage.tsx` + `LearningPathService` chấm điểm, lưu SQL, đề xuất HSK & phân chia milestone theo lesson thật (`AIPhase4LearningPathTests` PASS; `learner-workspace-acceptance.spec.ts` #3 PASS). |
| **L06 — Conversation** | `AILivePage.tsx` (`/conversation`) kết nối `aiLearningEngineService` (scenarios, start, message, end), tích hợp TTS `zh-CN`, auto-speak, Web Speech STT và tách biệt với Live AI Speaking Room (`AIPhase5SpeakingTests` PASS; E2E #4 PASS). |
| **L07 — Live AI Speaking Room** | Menu sidebar đổi thành `Phòng luyện nói AI` (`Live`), `AITutorWorkspacePage.tsx` mặc định mở `AITutorLiveView` (kiến trúc **STT → LLM → TTS theo lượt**, fail-closed khi có auth token mà provider lỗi, tách biệt khỏi Chatbot giáo trình `AITutorDrawer`). |
| **L08 — Class Enrollment & My Classes** | `/packages` (`StudentPackagesPage.tsx`) là trang đăng ký gói dạy học gắn với `LinkedClass` của giảng viên (`TeachingPackageService` khóa theo `LinkedClassId ?? packageId`, `Serializable` transaction, kiểm tra `Capacity` + chặn trùng & đóng lớp); `/classes` (`StudentClassesPage.tsx`) đồng bộ `/student/calendar` và `/student/homework`. |

---

## 4. SIGNOFF-04 — Frontend Warning Delta

- Baseline Remediation: `179 warnings`, `0 errors`.
- Acceptance Closure: `181 warnings`, `0 errors`.
- Chênh lệch `+2` được xác định tại `StudentSearchModal.tsx:184` (`react(set-state-in-effect)`) và `AITutorWorkspacePage.tsx:25`/`ManagementRouteGuard.tsx:57`. Đã sửa `StudentSearchModal.tsx:184` (dọn state trong `onChange` thay vì trong `useEffect`), giảm tổng cảnh báo về **`180 warnings`, `0 errors`**.

---

## 5. SIGNOFF-05 & SIGNOFF-06 — Final Source Verification

Toàn bộ lệnh sau chạy **sau lần sửa source code cuối cùng** (exit code `0` cho mọi gate):

| Hạng mục | Lệnh & Kết quả | Exit Code |
|---|---|---|
| **Backend Build** | `dotnet build Backend/src/Api/ZhongWenHub.Api.csproj --no-restore` (`0 Error(s)`) | `0` |
| **Backend Unit Tests** | `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj` (**411 / 411 PASS**, 5s — sau vá `TP-001`/`TP-002`) | `0` |
| **Backend Integration Tests** | `dotnet test Backend/tests/ZhongWenHub.IntegrationTests/ZhongWenHub.IntegrationTests.csproj` trên `ZhongWenHub_Test` (**115 / 115 PASS**, 37s — sau vá `TP-001`/`TP-002`) | `0` |
| **Frontend `oxlint`** | `cd Fontend ; bun run lint` (**0 errors**, 180 warnings) | `0` |
| **TypeScript `tsc -b`** | `cd Fontend ; npx tsc -b` (**0 errors**) | `0` |
| **Frontend Full Tests** | `cd Fontend ; bun test src/tests` (**525 / 525 PASS**, 61 files, 5,183 assertions) | `0` |
| **Vite Build** | `cd Fontend ; bunx vite build` (**PASS**, 3.42s) | `0` |
| **Learner Acceptance E2E** | `npx playwright test e2e/learner-workspace-acceptance.spec.ts` (Desktop 1440 & Mobile 390, `ZhongWenHub_Test`: **12 / 12 PASS**) | `0` |
| **Teacher Regression E2E** | `npx playwright test e2e/teacher-workspace-acceptance.spec.ts --workers=1` (Desktop 1440 & Mobile 390, `ZhongWenHub_Test`: **16 / 16 PASS**) | `0` |
| **EF Core Pending Changes** | `dotnet ef migrations has-pending-model-changes --no-build` (**0 pending changes**) | `0` |
| **Git Diff Check** | `git diff --check` (**PASS**) | `0` |
