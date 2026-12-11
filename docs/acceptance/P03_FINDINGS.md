# P03 Findings Report — P02 Supplemental & P03 Student Self-Learning Audit

- **Baseline:** `0785d6d` | **Remediation commit:** `dc78f2f36f910202718c69abcb687147481ba444` (`integration/zhongwenhub-consolidated`)
- **Environment:** `ASPNETCORE_ENVIRONMENT=Testing`, FE `vite preview` (`http://127.0.0.1:5173/ZhongWenHub`), BE (`http://127.0.0.1:5000`), DB `ZhongWenHub_Test` (`.\SQLEXPRESS`, `ZhongWenHub_Dev` zero-write).
- **Evidence local:** `.tmp/acceptance/20261211/P03/` (`p02-add-audit.json`, `p03-audit.json`, screenshots).
- **Chính sách áp dụng:** `REPORT FIRST, FIX AFTER APPROVAL` — chưa chỉnh sửa source FE, BE, hoặc SQL trong lượt A.

---

## 1. Kết quả kiểm thử P02 bổ sung (Playwright thật)

| Case ID | Mô tả | Kết quả | Chi tiết quan sát & đối chiếu |
|---|---|---|---|
| `P02-ADD-01` | Tạo/sửa/xuất bản bài học (`AdminCurriculumPage` -> `AdminLessonEditorPage`) | **PARTIAL / FINDING** | Mở được `/management/content-manager/curriculum/lessons/aaaaaaaa-4444-4444-4444-444444444444/edit` và lưu nháp thành công. Tuy nhiên: (1) tạo bài mới trong `LessonDetailDrawer` bị chặn hoặc không tạo được bản ghi mới khi chưa vượt quota/trùng số; (2) trên `AdminLessonEditorPage`, nút **Xuất bản** không hiển thị (`pubVisible=false, pubDisabled=true`) khi bài ở trạng thái `DRAFT` hoặc do rule 4-eyes (*"Người xuất bản phải khác người chỉnh sửa hoặc gửi duyệt gần nhất"*). |
| `P02-ADD-02` | Import Excel hợp lệ (`ExcelImportExport`) | **PASS** | Tải mẫu `.xlsx` thành công (`Mẫu Excel`), tải lên lại vào modal `Nhập / Xuất`, chạy `Xem trước dữ liệu` (`canConfirm=true`) và bấm `Xác nhận nhập` thành công. |
| `P02-ADD-03` | Tab Chữ Hán (`CharacterTab` trong Kho HSK) | **FINDING (`UI MISSING`)** | Tab `Chữ Hán` hiển thị `0` mục và **không có nút Tạo/Thêm chữ Hán** (`hasAddCharBtn=false`), chỉ có action chỉnh sửa khi đã có bản ghi. |
| `P02-ADD-04` | Thêm câu hỏi vào đề thi, duyệt & xuất bản đề thi; kiểm duyệt | **PASS (kèm FINDING P2)** | Thêm được câu hỏi vào đề `QA-UGLU6`, gửi kiểm duyệt và xuất bản thành công (`Đã xuất bản`, `Câu hỏi (1)`). Tuy nhiên bảng hiển thị `Đạt: 120/20 điểm` vì `passingScore` mặc định `120` lớn hơn tổng điểm thực tế `20` của 1 câu hỏi. |

---

## 2. Kết quả kiểm thử P03 — Student Self-learning (Playwright thật)

Tài khoản kiểm thử chính: `student.an.demo@zhongwenhub.edu.vn` (`38D2FBF1-6CA2-4A95-B9C4-7D6CAD08F569`) và tài khoản đối chiếu cô lập: `student.binh.demo@zhongwenhub.edu.vn`.

| Case ID | Luồng kiểm thử | Kết quả | Chi tiết quan sát & đối chiếu SQL |
|---|---|---|---|
| `P03-01a` | Student Dashboard (`/dashboard`) | **PASS** | Hiển thị đầy đủ nội dung (len=1705), không lỗi console/401. |
| `P03-01b` | Lộ trình học (`/learning-path`) | **PASS** | Hiển thị bài đã `PUBLISHED` (`Chào bạn`), **không** rò rỉ bài `DRAFT` (`Bản thảo`). |
| `P03-01c` | Học bài chế độ Focus (`/lesson/aaaaaaaa-1111-1111-1111-111111111111/focus`) | **PARTIAL / FINDING** | Đi qua 8 bước học (`stepClicks=8`), nhưng đối chiếu SQL `dbo.student_learning_profiles` cho thấy `XpTotal = 0`, `student_lesson_progress` có `1` bản ghi (chưa hoàn thành đủ điều kiện cộng XP hoặc chưa đồng bộ xong). |
| `P03-02a` | Từ vựng & Flashcard (`/vocabulary`, `?mode=flashcard`) | **PASS** | Học viên tìm thấy từ vựng QA `测` vừa xuất bản từ P02; chế độ Flashcard mở và lật thẻ hoạt động. |
| `P03-02b` | Ngữ pháp (`/grammar`) | **PASS** | Tải cấu trúc và ví dụ ngữ pháp bình thường (len=1187). |
| `P03-03a` | Luyện tập (`/practice`) | **PASS** | Chọn cấu hình và bấm `Bắt đầu`, vào phiên luyện tập bình thường. |
| `P03-03b` | Thi thử HSK (`/mock-exams`) | **PARTIAL / FINDING** | Học viên thấy đề thi vừa xuất bản (`QA-UGLU6`), bấm bắt đầu vào màn hình làm bài (`started=true`), nhưng luồng `Nộp bài` cần mở `Kết thúc lượt thi` / modal xác nhận nên chưa hoàn tất submit (`submitted=false`, SQL `student_exam_attempts = 0`). |
| `P03-03c` | Trò chơi (`/games`) | **FINDING** | Trang tải bình thường nhưng `LearningGamesPage` chỉ chạy state local trên trình duyệt, không gọi API lưu điểm/XP về Backend. |
| `P03-03d` | Thư viện Video (`/videos`) | **FINDING** | Học viên nhìn thấy video đã xuất bản (`4lHwBZr66so`), nhưng nút mở chi tiết dùng `<button className="student-video-card-open" aria-label="Xem ...">` thay vì link `<a href>` nên thao tác điều hướng dễ miss selector/a11y; cần kiểm chứng thêm trang `/videos/:videoId`. |
| `P03-04a` | Progress, Learning Results, Achievements, Leaderboard | **FINDING** | `/progress` và `/learning-results` dùng API thật; tuy nhiên `/achievements` dùng **mảng tĩnh 100%** và `/leaderboard` là **placeholder tĩnh** (*"Bảng xếp hạng đang được phát triển"*). |
| `P03-04b` | Cô lập dữ liệu Student B (`student.binh.demo`) | **PASS** | Student B vào `/learning-results` không thấy dữ liệu của Student A (`Nguyễn Văn An`). |

---

## 3. Danh sách Findings & Đề xuất xử lý (P0–P3)

### F01 (P1 — Lỗi rò rỉ API sai role): `useCurrentStudent` gọi `/api/v1/teacher/my-enrolled-classes` ở mọi cổng quản trị
- **Vị trí:** `Fontend/src/features/auth/services/student-identity.adapter.ts:140-144`
- **Hiện tượng:** Khi `CONTENT_MANAGER` (hoặc `ADMIN` / `TEACHER`) đăng nhập và mở bất kỳ trang nào trong `/management/*`, `AppProviders -> LearningStateProvider -> useCurrentStudent()` vẫn gọi `teacherPortalService.getActiveClassIdsForStudentAsync(current.id)` -> `GET /api/v1/teacher/my-enrolled-classes`, gây lỗi `403 Forbidden` liên tục trên network log.
- **Nguyên nhân:** `useCurrentStudent` chỉ kiểm tra `!isMockStudent && current.id`, không kiểm tra `user.role === 'STUDENT'`.
- **Phương án sửa tối thiểu:** Kiểm tra `authUser?.role === 'STUDENT'` trong `useCurrentStudent` trước khi gọi `getActiveClassIdsForStudentAsync`.
- **Phạm vi ảnh hưởng & Regression:** `student-identity.adapter.ts`, `LearningStateProvider`; chạy `bun test src/tests` (`teacher-class-management.test.ts`).
- **Phân loại rule:** `KEEP` (chỉ gọi đúng role `STUDENT`).

### F02 (P1 — Dữ liệu tĩnh): `AchievementsPage` dùng dữ liệu hardcode giả lập
- **Vị trí:** `Fontend/src/features/achievements/pages/AchievementsPage.tsx:20-85`
- **Hiện tượng:** Toàn bộ huy hiệu, trạng thái `isUnlocked: true` và ngày đạt (`01/10/2026`, `08/10/2026`, `10/10/2026`) đều là mảng tĩnh `ACHIEVEMENTS`, không phản ánh XP, chuỗi ngày học, bài học hoàn thành hoặc lượt thi thực tế của học viên.
- **Phương án sửa tối thiểu:** Tính trạng thái mở khóa/tiến độ huy hiệu dựa trên dữ liệu thật từ `LearningStateContext` + `studentProgressService` / `mockExamReadService` (hoặc gắn nhãn rõ nếu Backend chưa có bảng `student_achievements`).
- **Phân loại:** Dữ liệu tĩnh (`MOCK/STATIC`), cần `SIMPLIFY` / nối dữ liệu thật.

### F03 (P2 — Chức năng chưa hoàn thiện / placeholder): `LeaderboardPage` & `LearningGamesPage`
- **Vị trí:**
  - `Fontend/src/features/leaderboard/pages/LeaderboardPage.tsx:83` (*"Bảng xếp hạng đang được phát triển"*)
  - `Fontend/src/features/games/` (chỉ lưu state client, không gọi API lưu điểm/XP)
- **Hiện tượng:** Học viên vào `/leaderboard` thấy màn hình đang phát triển; chơi `/games` không ghi nhận tiến độ/XP vào SQL.
- **Phương án đề xuất:** `NEED-DECISION` — (A) Giữ nguyên thông báo trung thực cho demo (không fake số liệu), hoặc (B) nối API bảng xếp hạng XP thật từ `student_learning_profiles` (ẩn PII) và API ghi nhận XP game nếu cần cho demo.

### F04 (P2 — Quy tắc xuất bản phức tạp & thiếu nút tạo Chữ Hán):
- **Vị trí:**
  - `Fontend/src/management/admin/content/pages/AdminLessonEditorPage.tsx:624-629` (yêu cầu `PENDING_REVIEW` + 4-eyes *"Người xuất bản phải khác người chỉnh sửa hoặc gửi duyệt gần nhất"*)
  - `Fontend/src/management/admin/content/components/CharacterTab.tsx` (0 bản ghi trong `ZhongWenHub_Test`, không có nút tạo mới Chữ Hán)
  - `Fontend/src/management/admin/content/pages/AdminExamRepositoryPage.tsx` (cho phép xuất bản đề thi khi `passingScore` 120 > tổng điểm thực tế 20 của các câu hỏi trong đề)
- **Đề xuất:**
  - `AdminLessonEditorPage` 4-eyes: `NEED-DECISION` (`SIMPLIFY` cho phép `CONTENT_MANAGER` tự duyệt/xuất bản trong demo, hoặc giữ 4-eyes và bổ sung luồng kiểm thử 2 tài khoản CM `content.trong.demo` -> `content.lananh.demo`).
  - `CharacterTab`: `UI MISSING` — bổ sung nút `Thêm chữ Hán` hoặc seed/import mẫu nếu cần cho P02/P03.
  - `AdminExamRepositoryPage`: thêm cảnh báo/validation khi `passingScore > totalMaxScore` lúc xuất bản đề thi.

### F05 (P2 — Bằng chứng P03-01c / P03-03b / P03-03d cần chạy sâu ở lượt B)
- Cần bổ sung kịch bản Playwright bấm hoàn thành toàn bộ bước bài học (`/lesson/:id/focus` -> kiểm tra `XpTotal` tăng đúng 1 lần trong SQL và không cộng trùng khi làm lại), nộp hoàn chỉnh 1 bài thi thử (`/mock-exams` -> bấm `Kết thúc lượt thi` -> xác nhận `Nộp bài` -> kiểm tra `student_exam_attempts`), và mở chi tiết video (`/videos/:videoId`).

---

## 4. Kết quả khắc phục & tái kiểm thử (P03-B — Sau khi được duyệt)

- **Regression sau sửa cuối:**
  - Frontend: `oxlint` 0 errors, `tsc -b && vite build` PASS, `bun test src/tests` **615 pass / 0 fail** (91 files).
  - Backend: `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore` **543 pass / 0 fail / 0 skipped**.

| Finding | Trước khi sửa (P03-A) | Đã sửa (P03-B) | Kết quả tái kiểm thử (Playwright + SQL) |
|---|---|---|---|
| `F01` | `useCurrentStudent` gọi `my-enrolled-classes` ở mọi cổng quản trị (`403`). | Guard `session.role !== 'STUDENT'` & `!authTokenService.getAccessToken()` trong `student-identity.adapter.ts`. | **PASS** — `403 my-enrolled-classes count=0` trên cổng Content Manager. |
| `F02` | `AchievementsPage` dùng mảng tĩnh hardcode ngày `01/10/2026`. | Kết nối `useLearningState()` (`xpTotal`, `completedLessonIds`, `streakDays`, `learnedVocabCount`) + `mockExamReadService.getMyAttempts()`. | **PASS** — hiển thị tiến độ/XP thật (`Đồng bộ trực tiếp từ tiến độ học tập thực tế`), không còn ngày giả. |
| `F03` | `/leaderboard` hiện placeholder trên menu; `/games` không lưu XP. | Ẩn `/leaderboard` khỏi `student-navigation.config.ts` & `StudentBottomNav.tsx`; nối `LearningGamesPage` với `recordPracticeSession` (idempotent theo `sessionId`). | **PASS** — `Leaderboard links in DOM=0`; game XP dùng cơ chế idempotent `practice_session_<id>`. |
| `F04` | Bài học còn hint 4-eyes & quota HSK 2.0 chặn tạo bài; `CharacterTab` thiếu tạo mới; đề thi cho xuất bản khi `passingScore > totalPoints`. | Gỡ 4-eyes & quota chặn tạo bài ở `AdminLessonEditorPage.tsx` / `LessonDetailDrawer.tsx`; thêm `POST /api/v1/content/characters` + UI tạo chữ Hán; chặn `passingScore > totalPoints` ở cả `ExamService.cs` và `ExamFormModal.tsx` / `AdminExamRepositoryPage.tsx`. | **PASS** — Tạo chữ Hán `'好'` (`hǎo`) lưu SQL (`dbo.hanzi_characters`); chặn xuất bản đề thi `120 > 20` với thông báo rõ ràng. |
| `F05` | Chưa có bằng chứng submit mock-exam & đối chiếu XP SQL sau hoàn thành bài. | Chạy Playwright thật hoàn thành bài học focus (`/lesson/aaaaaaaa-1111-1111-1111-111111111111/focus`), nộp bài thi thử (`/mock-exams`), mở chi tiết video (`/videos/55b00a0f-7974-4917-9df0-50940104f4f2`). | **PASS** — SQL `ZhongWenHub_Test`: `XpTotal = 20` (không cộng trùng qua 3 lần chạy), `student_lesson_progress = 1`, `student_exam_attempts` (`C0175B99-...`, `SUBMITTED`). |

---

## 5. P03-C — Final Remediation & Acceptance (4 FIX từ Codex Review `0785d6d`)

**Trạng thái:** **`P03-C CLOSURE PASS — READY FOR CODEX APPROVAL`**
**Môi trường kiểm thử:** `ZhongWenHub_Test` (cô lập hoàn toàn; **không ghi `ZhongWenHub_Dev` hoặc DB thực tế**).

### 5.1 Danh sách file thay đổi trong commit remediation `dc78f2f` (10 file: 8 source/test + 2 báo cáo)
- `Backend/src/Business/Content/ContentService.cs`
- `Backend/src/Api/Controllers/ContentController.cs`
- `Backend/src/Business/Learning/LearningService.cs`
- `Backend/tests/ZhongWenHub.UnitTests/CurriculumCreationRulesTests.cs`
- `Fontend/src/management/admin/content/pages/AdminLessonEditorPage.tsx`
- `Fontend/src/management/admin/content/components/editor/ValidationModal.tsx`
- `Fontend/src/management/admin/content/components/LessonDetailDrawer.tsx`
- `Fontend/src/management/admin/content/components/CharacterDetailDrawer.tsx`
- `docs/acceptance/P03_FINDINGS.md`
- `docs/acceptance/GRADUATION_DEMO_ACCEPTANCE.md`

### 5.2 Nguyên nhân và cách sửa từng FIX
| FIX | Nguyên nhân trước khi sửa | Cách sửa đã triển khai |
|---|---|---|
| **FIX-01** Đơn giản hóa xuất bản bài học (`DRAFT → PUBLISHED → ARCHIVED`) | `AdminLessonEditorPage.handlePublish` vẫn chặn `savedLesson.status !== 'PENDING_REVIEW'`, `ValidationModal` còn nút `Gửi duyệt`, `LessonDetailDrawer` còn hiển thị `PENDING_REVIEW` mặc định cho mọi bài học. | Bỏ check `PENDING_REVIEW` ở `AdminLessonEditorPage.handlePublish` (`savedLesson.status === 'PUBLISHED'` mới chặn), ẩn `onSubmitForReview` / nút `Gửi duyệt`, chỉ giữ option `PENDING_REVIEW` trong `LessonDetailDrawer` khi bài dữ liệu cũ đang ở `PENDING_REVIEW`. Giữ nguyên authorization, ownership, readiness gates và parent course/unit validation ở BE (`ContentService.cs`). |
| **FIX-02** Bỏ quota số lượng bài học | `ValidateAndNormalizeNewLessonCreation` trong `ContentService.cs` ném lỗi chặn tạo bài khi vượt `ResolveStandardCurriculumLimit` nếu không bật `AllowExceedStandardLimit`; `LessonDetailDrawer.tsx` còn cảnh báo + checkbox vượt định mức. | Giữ `ResolveStandardCurriculumLimit` cho thống kê nhưng gỡ bỏ hard-block theo số lượng bài trong `ValidateAndNormalizeNewLessonCreation`, giữ nguyên check không cho tạo trực tiếp `PUBLISHED` và duplicate `LessonNumber`; gỡ cảnh báo/checkbox quota trên `LessonDetailDrawer.tsx`; cập nhật `CurriculumCreationRulesTests.cs`. |
| **FIX-03** Chống cộng trùng XP trò chơi | `RecordPracticeSessionAsync` (`LearningService.cs`) cộng XP và tăng `DailyActivity` trước khi kiểm tra trùng `EventId = practice_session_<SessionId>`, có thể gây HTTP 500 hoặc cộng trùng khi retry / concurrent. | Kiểm tra trước `AnyAsync(x => x.UserId == userId && x.EventId == eventId)` trước khi cộng `DailyActivity`/`XpTotal`, bọc `SaveChangesAsync` với `catch (DbUpdateException ex) when (IsXpEventUniqueViolation(ex))` kèm `ChangeTracker.Clear()` để trả kết quả ổn định không HTTP 500; giữ nguyên ném lại các lỗi DB khác. |
| **FIX-04** Tạo chữ Hán ổn định (concurrency & duplicate) | `CreateHanziCharacterAsync` chưa bắt unique constraint `idx_hanzi_characters_character` khi 2 request tạo đồng thời; `CharacterDetailDrawer.tsx` chưa `await onSave` nên nuốt lỗi 409 mà không hiển thị cho người dùng. | Thêm check trùng + `catch (DbUpdateException ex) when (IsHanziDuplicateException(ex))` trả `InvalidOperationException("Chữ Hán đã tồn tại: '<ch>'.")` -> `ContentController` map HTTP `409 Conflict` (không nuốt các `DbUpdateException` khác như lỗi truncation `2628`); cập nhật `CharacterDetailDrawer.tsx` `await onSave` và hiển thị `<div role="alert">`. |

### 5.3 Kết quả kiểm thử sau lần sửa cuối
- **Frontend Regression:** `oxlint` 0 errors (166 warnings), `vite build` PASS, `bun test src/tests` **615 pass / 0 fail** (91 files).
- **Backend Unit Tests:** `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj --no-restore` **543 pass / 0 fail / 0 skip**.
- **Targeted SQL Integration (`ZhongWenHub_Test`, 9/9 PASS):**
  - `IT-01_create_lesson_without_quota_override`: PASS (`201`, không cần `allowExceedStandardLimit`)
  - `IT-02_publish_incomplete_lesson_rejected`: PASS (`400`)
  - `IT-03_student_publish_lesson_forbidden`: PASS (`403`)
  - `IT-04_lesson_archive_pending_draft_direct_publish`: PASS (`arch=200, repub=200, pend=200, pendPub=200, draft=200, draftPub=200`)
  - `IT-05_student_cannot_access_draft_lesson`: PASS (`404`)
  - `IT-06_xp_concurrent_and_retry_idempotent`: PASS (`statuses=[200,200,200]`, `txCount=1`, `xpBefore=140 -> xpAfter=170`)
  - `IT-07_xp_new_session_awards_once`: PASS (`200`, `xpAfterNew=200`)
  - `IT-08_hanzi_student_unauthorized`: PASS (`403`)
  - `IT-09_hanzi_concurrent_and_duplicate_safe`: PASS (`char=茶`, `concStatuses=[201,409]`, `seqDupStatus=409`, `msg="Chữ Hán đã tồn tại: '茶'."`, `sqlCount=1`)
- **Playwright Browser + SQL Read-back (`ZhongWenHub_Test`, 12/12 PASS):**
  - `PW01_cm_create_lesson_above_quota`: PASS (`hasQuotaCheckbox=false, createdVisible=true`)
  - `PW02_editor_modal_no_submit_review_button`: PASS (`submitReviewBtnCount=0`)
  - `PW03_archive_and_direct_republish_ui`: PASS (`archRepubOk=true`)
  - `PW04_student_access_published_lesson`: PASS (`/lesson/aaaaaaaa-1111-1111-1111-111111111111/focus`)
  - `PW05_student_game_earns_xp_once`: PASS (`xpBefore=200 -> xpAfter=230`, `txDelta=1`, `dailyXpDelta=30`)
  - `PW06_refresh_games_no_double_xp`: PASS (`xpAfterRefresh=230`, `txAfterRefresh=8`, `dailyXpAfterRefresh=230` — không cộng trùng khi refresh)
  - `PW07_hanzi_create_and_duplicate_message`: PASS (`freshChar=秋`, `sqlCount=1`, `hasDupMsg=true`)
  - `PW08_exam_passing_gt_total_blocked`: PASS
  - Regression: `REG_F01` PASS (`403 my-enrolled-classes = 0`), `REG_F02` PASS, `REG_F03` PASS (`leaderboardLinks = 0`), `REG_F05` PASS (`mockCards=2`, video detail).

### 5.4 Blocker / tồn đọng
- Không còn lỗi nghiệp vụ FE/BE không đồng nhất hoặc HTTP 500 trong phạm vi 4 FIX đã kiểm thử.
- Không ghi `ZhongWenHub_Dev` hoặc DB thực tế.

---

## 6. P03-C Closure Cleanup (`CL-01`..`CL-03`)

- **CL-01 (Chuẩn hóa báo cáo):** Loại bỏ metadata `8edce05`, tách rõ baseline (`0785d6d`), commit remediation (`dc78f2f36f910202718c69abcb687147481ba444`, 10 file) và batch closure hiện tại (không ghi SHA tự tham chiếu); dọn trailing whitespace và blank line cuối file để `git diff --check` sạch.
- **CL-02 (Dọn residue quota):** Gỡ prop thừa (`hskLevel`, `standardLessonLimit`, `currentCourseLessonCount`) và `allowExceedStandardLimit: true` khỏi `LessonDetailDrawer.tsx` và `AdminCurriculumPage.tsx`; giữ `allowExceedStandardLimit?: boolean` trong `curriculum.types.ts` ở mức legacy compatibility field (không còn tác dụng chặn tạo bài học).
- **CL-03 (Test xuất bản lại `ARCHIVED → PUBLISHED`):** Bổ sung `ValidateLessonPublishTransition_AllowsRepublishFromArchivedWhenReadyAndBlocksWhenIncomplete` trong `LessonPublicationWorkflowTests.cs` kiểm tra `ARCHIVED → PUBLISHED` thành công khi đủ điều kiện, bị từ chối khi thiếu readiness hoặc Unit cha chưa xuất bản, giữ nguyên `DRAFT → PUBLISHED` và authorization.
- **File thay đổi trong batch closure (6 file):**
  - `Fontend/src/management/admin/content/components/LessonDetailDrawer.tsx`
  - `Fontend/src/management/admin/content/pages/AdminCurriculumPage.tsx`
  - `Fontend/src/management/admin/content/types/curriculum.types.ts`
  - `Backend/tests/ZhongWenHub.UnitTests/LessonPublicationWorkflowTests.cs`
  - `docs/acceptance/P03_FINDINGS.md`
  - `docs/acceptance/GRADUATION_DEMO_ACCEPTANCE.md`
