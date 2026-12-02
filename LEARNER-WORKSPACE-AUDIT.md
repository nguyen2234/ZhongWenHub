# LEARNER-WORKSPACE-AUDIT

- **Ngày kiểm toán**: 2026-11-27
- **Branch**: `fix/full-stack-review-integration` (`82d43261b1e83ba41b2d49289f87f8d1bb92dfcb`)
- **Database Safety**: `ZhongWenHub_Dev` Zero-Write; mọi kiểm thử ghi dữ liệu & migration chỉ chạy trên `ZhongWenHub_Test`.
- **EF Core Model Status**: `No changes have been made to the model since the last migration.`

---

## 1. Ma trận kiểm toán hiện trạng (L01 – L09)

| Mã | Phân hệ | Trạng thái | Phát hiện cụ thể từ mã nguồn |
|---|---|---|---|
| **L01** | Header & Account (`StudentLayout.tsx`, `student-navigation.config.ts`) | `PARTIAL / NEEDS_FIX` | Header vẫn hiển thị `HSKLevel`, `Flame` streak pill và `XPIndicator` (`StudentLayout.tsx:514-543`). Cần loại bỏ các chỉ số HSK/pin/chuỗi/XP khỏi header; giữ tìm kiếm, thông báo, menu tài khoản (hồ sơ, lớp học của tôi, gói dạy học, gói học VIP, hỗ trợ báo lỗi, chuyển cổng theo quyền thực tế, đăng xuất). Cần xác minh RBAC chặn truy cập URL trái phép. |
| **L02** | HSK Curriculum & Progress (`HskTextbookLessonPage.tsx`, `LessonPracticeModal.tsx`, `QuizStep.tsx`, `LearningService.cs`) | `BROKEN / PARTIAL` | `HskTextbookLessonPage.tsx:172-182` tính `readingProgress` theo `window.scrollY`. Cần đảm bảo không dùng scroll đơn thuần để đánh dấu hoàn thành bài học; kiểm tra lỗi nhiều đáp án trắc nghiệm cùng sáng trong `QuizStep.tsx` / `LessonExperience`; đảm bảo AI Chatbot nhận ngữ cảnh bài học hiện tại. |
| **L03** | Exercise System (`PracticePage.tsx`, `PracticeCenter.tsx`, `AIExerciseGeneratorPage.tsx`, `AILearningEngineController.cs`) | `PARTIAL` | Đã có `PracticeCenter` và `AIExerciseGeneratorPage`, nhưng chưa thống nhất giao diện bài tập với 3 chế độ (ngẫu nhiên từ ngân hàng câu hỏi, theo chủ đề, cá nhân hóa AI theo điểm yếu), validate schema/đáp án AI và lưu lịch sử + nguồn câu hỏi đầy đủ. |
| **L04** | Learner Dashboard (`DashboardPage.tsx`, `LearningService.cs`) | `BROKEN / MOCK` | `DashboardPage.tsx:197` hardcode `todayVocab` (`坚持`). Còn hiển thị bảng xếp hạng tuần; cần thay bằng slideshow 5 từ ngẫu nhiên từ dữ liệu thật, sửa điểm danh/chuỗi chống điểm danh trùng ngày, bổ sung biểu đồ tiến độ, kỹ năng yếu, empty state + gợi ý placement test khi chưa có dữ liệu, sửa các link sai và thiết kế lại truy cập nhanh. |
| **L05** | Personalized Learning Path (`LearningPathPage.tsx`, `LearningPathController.cs`, `DiagnosticAssessmentPage.tsx`) | `PARTIAL` | Đã có `LearningPathController` và `DiagnosticAssessmentPage`, cần liên kết lộ trình chặt chẽ với bài học thực tế, Placement Test từ ngân hàng câu hỏi / AI đã kiểm tra, và AI Recommendation dựa trên kết quả học tập thực tế. |
| **L06** | Conversation (`AILivePage.tsx`, `AILearningEngineController.cs`) | `BROKEN / PARTIAL` | Route `/conversation` trỏ tới `AILivePage.tsx` (hiện chỉ là "Hội thoại văn bản V1", thiếu luồng âm thanh/TTS/STT và xử lý lỗi audio/API đầy đủ). Cần audit & sửa toàn diện FE → API → Audio và thêm regression test. |
| **L07** | Live AI Speaking Room (`AITutorWorkspacePage.tsx`, `AITutorLiveView.tsx`, `AITutorController.cs`) | `PARTIAL / MOCK_RISK` | `AITutorWorkspacePage.tsx` đang gộp chat và live; cần chuyển thành Phòng luyện nói Live AI đơn giản (trạng thái kết nối, microphone, kết thúc phiên, phụ đề, streaming/audio qua AI Provider thật hoặc báo lỗi minh bạch nếu provider không hỗ trợ voice/live, cleanup, timeout, quota, usage log), tách riêng AI Chatbot theo ngữ cảnh giáo trình. |
| **L08** | Learn With Teacher (`StudentClassesPage.tsx`, `StudentPackagesPage.tsx`, `StudentHomeworkListPage.tsx`, `TeacherCalendarController.cs`) | `PARTIAL` | Backend đã có `TeacherClassesController` (`my-enrolled-classes`), `TeacherPackagesController`, `StudentHomeworkController`, `TeacherCalendarController` (`api/v1/student/calendar`). Frontend chưa gom thành nhóm menu **"Học cùng giáo viên"** (Đăng ký lớp học & Lớp học của tôi) và chưa tích hợp đầy đủ lịch học, bài giảng, bài tập, điểm số, nhận xét, làm lại bài trong cùng luồng. |
| **L09** | Testing & Final Gate | `PENDING` | Cần bổ sung unit, integration, frontend test, Playwright Desktop/Mobile E2E và Codex Review theo từng phạm vi nhỏ. |

---

## 2. Thành phần dùng chung với Cổng Giáo viên (Tái sử dụng)
- `TeacherPackagesController` & `TeachingPackageService` (đăng ký gói dạy học).
- `TeacherClassesController` (`my-enrolled-classes`) & `TeacherCalendarController` (`api/v1/student/calendar`).
- `StudentHomeworkController` & `StudentHomeworkService` (làm bài, nộp bài, xem kết quả đã công bố, `RetakeRequested` +1 lượt).
- `SupportTicketsController` & `NotificationsController` (báo lỗi và thông báo).
- `ConfigurableAIProvider` & `EfAIUsageLogger` (điều phối AI Provider do Admin cấu hình).
