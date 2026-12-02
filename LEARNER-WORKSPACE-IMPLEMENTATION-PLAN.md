# LEARNER-WORKSPACE-IMPLEMENTATION-PLAN

## Thứ tự triển khai & Acceptance Criteria

### Phase 0: Audit (Hoàn thành)
- Kiểm tra toàn diện route, controller, service, UI người học.
- Xuất `LEARNER-WORKSPACE-AUDIT.md` và `LEARNER-WORKSPACE-IMPLEMENTATION-PLAN.md`.

### Phase 1: HSK Curriculum, Progress & Exercise (L02, L03)
- **L02**:
  - Sửa `QuizStep.tsx` / `LessonExperience` để chọn 1 đáp án chỉ highlight đúng 1 đáp án (tách state theo `questionId`/index).
  - Đồng bộ tiến độ HSK giữa `HskTextbookLessonPage`, `LearningPathPage`, `DashboardPage` qua `LearningService` (`GetHskProgressAsync` + `CompleteLessonAsync`); tuyệt đối không dùng sự kiện scroll để hoàn thành bài học.
  - Truyền ngữ cảnh bài học hiện tại (`lessonId`, `title`, `vocabularies`, `grammar`) vào AI Chatbot (`AITutorContext` / `AITutorDrawer`).
- **L03**:
  - Nâng cấp `PracticePage.tsx` / `PracticeCenter.tsx` hỗ trợ 3 chế độ: Ngẫu nhiên từ Ngân hàng câu hỏi, Theo chủ đề, Cá nhân hóa bằng AI từ kiến thức yếu.
  - Validate schema & đáp án câu hỏi AI ở Backend (`AILearningEngineController` / `ExerciseGeneration`), lưu lịch sử, điểm số và nguồn câu hỏi vào SQL.

### Phase 2: Dashboard & Personalized Learning Path (L04, L05)
- **L04**:
  - Loại bỏ `todayVocab` hardcode và bảng xếp hạng tuần khỏi `DashboardPage.tsx`.
  - Bổ sung API/query lấy 5 từ vựng ngẫu nhiên từ dữ liệu thật (`VocabularyItems`) hiển thị dạng slideshow có audio phát âm.
  - Sửa điểm danh & chuỗi học tập ở Backend (`LearningService`) chống điểm danh trùng trong cùng ngày (theo múi giờ `Asia/Ho_Chi_Minh`).
  - Sửa các link sai, bổ sung gợi ý bài học, biểu đồ tiến độ, kỹ năng còn yếu, empty state + gợi ý Placement Test khi chưa có dữ liệu, thiết kế lại truy cập nhanh.
- **L05**:
  - Liên kết `LearningPathPage` với bài học thật, Placement Test từ Question Bank/AI đã validate, và AI Recommendation từ kết quả học tập thật.

### Phase 3: Learn With Teacher (L08)
- Thêm nhóm menu **Học cùng giáo viên** trong `student-navigation.config.ts`: **Đăng ký lớp học** (`/packages`) và **Lớp học của tôi** (`/classes`).
- Nâng cấp `StudentClassesPage.tsx` tích hợp: danh sách lớp đang học, lịch học từ `/api/v1/student/calendar`, bài giảng liên quan, bài tập được giao (`/homework`), nộp bài, điểm số, nhận xét đã công bố và nút làm lại khi được cấp quyền (`RetakeRequested`).
- Không tạo bảng/service trùng lặp và không làm tái phát lỗi đã sửa trong `TEACHER-FINAL-REMEDIATION`.

### Phase 4: Conversation & Live AI (L06, L07)
- **L06**:
  - Kiểm tra toàn bộ luồng `AILivePage` (`/conversation`) và `AILearningEngineController` (`conversations/*`), bổ sung thu âm/phát âm thanh (Web Speech / MediaRecorder + backend audio endpoint) và xử lý lỗi rõ ràng.
  - Bổ sung regression test cho lỗi phát hiện được.
- **L07**:
  - Nâng cấp `AITutorWorkspacePage` / `AITutorLiveView` thành **Phòng luyện nói Live AI** đơn giản: trạng thái kết nối, microphone, kết thúc phiên, phụ đề.
  - Triển khai qua `ConfigurableAIProvider` thật với timeout, cancellation, session cleanup, quota và `EfAIUsageLogger` (không dùng mock để tuyên bố Live AI hoạt động).
  - Giữ AI Chatbot theo ngữ cảnh giáo trình như chức năng riêng.

### Phase 5: Header, Navigation & Responsive UI (L01)
- Loại bỏ HSK badge, pin, chuỗi học tập và XP khỏi header trong `StudentLayout.tsx`.
- Chuẩn hóa menu tài khoản (Hồ sơ, Cài đặt, Lớp học của tôi, Gói dạy học, Gói học VIP, Hỗ trợ & Báo lỗi, Chuyển cổng theo quyền thực tế, Đăng xuất) và Search modal + Notification bell.
- Kiểm tra RBAC chặn truy cập URL trái phép trên Desktop và Mobile.

### Phase 6: Independent Review, Remediation & Final Gate (L09)
- Bổ sung Unit Test, Integration Test (`ZhongWenHub_Test`), Frontend Test và Playwright E2E (Desktop 1440 & Mobile 390).
- Thực hiện Codex Review độc lập theo phạm vi nhỏ, sửa findings, re-review và xuất `LEARNER-WORKSPACE-FINAL-REPORT.md`.
