# CONTENT MANAGER — CROSS-ROLE INTEGRATION REPORT

## 1. Content Manager ↔ Teacher (CM11)
- **Hiện trạng đạt:**
  - Teacher chỉ có quyền đọc giáo trình hệ thống (`GET /api/v1/teacher/curricula/system`, `GET /api/v1/teacher/curricula/system/{courseId}`) và sao chép thành bản cá nhân (`POST /api/v1/teacher/curricula/system/{courseId}/copy`).
  - Bản sao `TeacherCurriculum` độc lập hoàn toàn với `CourseEntity` gốc; chỉnh sửa bản sao không ảnh hưởng giáo trình hệ thống.
  - Khi lớp chọn giáo trình (`PUT /api/v1/teacher/classes/{classId}/curriculum`), `TeacherClassService` chụp snapshot vào `TeachingClass.CurriculumSnapshotJson` cùng `CurriculumVersion` và `CurriculumSourceType`, đảm bảo cập nhật giáo trình hệ thống hoặc bản cá nhân sau đó không làm thay đổi nội dung lớp đang học.
  - Verified by: `TeacherBackendV2RegressionTests.Curriculum_CopyAndClassSnapshot_StayIndependent` (PASS).
- **Khoảng trống (Gap):**
  - Nếu Content Manager xóa cứng `CourseEntity` qua `DeleteCourseAsync` (`CM-BUG-04`), `TeachingClass.CourseId` sẽ bị `SetNull` (dù `CurriculumSnapshotJson` vẫn giữ nội dung). Cần chặn xóa cứng `CourseEntity` đang được tham chiếu.

## 2. Content Manager ↔ Student (CM12)
- **Hiện trạng đạt:**
  - Các endpoint public/Student (`ContentController`, `ExamsController`, `VideosController`) đều dùng cờ `publishedOnly = !IsStaff()`, đảm bảo nội dung `DRAFT`, `PENDING_REVIEW`, `ARCHIVED` không lộ ra ngoài cho Student/Anonymous.
  - Student xem giáo trình ổn định của lớp thông qua `GET /api/v1/teacher/classes/my-enrolled-classes/{classId}/curriculum` (`StudentAccess`, kiểm tra thành viên `ACTIVE`).
  - Xóa cứng bài học có tiến độ (`StudentLessonProgresses`) đã bị chặn ở `ContentService.DeleteLessonAsync`.
- **Khoảng trống (Gap):**
  - Chưa xác minh runtime thực tế trên SQL Server + trình duyệt cho luồng phát audio/hình ảnh/video và tiến độ học tập khi cập nhật nội dung hệ thống (`BLOCKED` do chưa có DB test độc lập).

## 3. Content Manager ↔ Support Staff
- **Hiện trạng đạt:**
  - Support Staff chuyển cấp ticket lên Content Manager; `ContentIssuesPage` kết nối thật tới `/api/v1/support/tickets/escalated/content-manager` với các hành động `claim`, `resolve`, `reopen`, `close`.
  - Verified by: `content-manager-workspace.test.ts` & `fe-13-3-api-readiness.test.ts` (PASS).
