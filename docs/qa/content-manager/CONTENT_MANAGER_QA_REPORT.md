# CONTENT MANAGER — FULL ROLE QA & INTEGRATION AUDIT REPORT

- **Branch:** `feature/teacher-backend-v2`
- **Commit SHA:** `74c1eff` (parent `e4ce087` Teacher Backend V2)
- **Workspace:** `D:\ZhongWenHub` (single worktree)
- **Role Name (Thực tế):** `CONTENT_MANAGER` (`RoleConstants.ContentManager`, Policy `PolicyConstants.ContentManagementAccess`)
- **Audit Scope:** Frontend (`Fontend/src/management/content-manager/`, `Fontend/src/management/admin/content/`, `Fontend/src/app/router/management.routes.tsx`), Backend (`ContentController`, `ExamsController`, `QuestionBankController`, `VideosController`, `SupportTicketsController`, `ContentService`, `ExamService`, `QuestionBankService`, `LearningVideoService`), EF Core Schema (`ApplicationDbContext`), Automated Tests.
- **Note on Live Runtime:** Do chính sách **Zero-Write** trên `ZhongWenHub_Dev` và chưa cấu hình SQL Server `_Test` độc lập, các kiểm thử runtime trên SQL Server thật và trình duyệt E2E được ghi nhận **BLOCKED / NOT TESTED**; các kiểm thử Unit Tests (462/462 Backend, 527/527 Frontend) và Static/Contract/Security Code Audit đã thực thi đầy đủ.

## 1. Tóm tắt kết quả kiểm thử
- **Tổng số test cases thiết kế:** 44 (CM-AUTH-01..06, CM-DASH-01..03, CM-CUR-01..06, CM-VER-01..04, CM-LES-01..05, CM-CONT-01..06, CM-PUB-01..04, CM-INT-01..05, CM-SEC-01..05)
- **PASS (xác minh qua automated tests & build):** 22
- **FAIL (lỗi phát hiện qua code/contract/route/build audit):** 8
- **BLOCKED / NOT TESTED (thiếu SQL Server `_Test` / trình duyệt live):** 14

## 2. Phân loại mức độ hoàn thiện chức năng
- **Triển khai hoàn chỉnh:** Quản lý từ vựng, ngữ pháp, bài tập (Exercises), ngân hàng câu hỏi (Question Bank), kho đề thi (Exams), video học tập + upload storage (`VideosController`, `LearningVideoService`), kiểm duyệt nội dung (`ContentModerationPage`), xử lý ticket chuyển cấp từ Support (`ContentIssuesPage`, `SupportTicketsController`), tích hợp Teacher sao chép/snapshot giáo trình hệ thống (`T06`).
- **Triển khai một phần / có lỗi tích hợp:**
  - **Dashboard & Quality Metrics:** Dữ liệu thống kê lấy từ API thật nhưng `ContentAuditService` chỉ sample `pageSize=100` để tính `publishedCount`/`hskDistribution`, và `ContentQualityMetricsPage.tsx` hardcode `94.6%` cho "Tỷ lệ duyệt thành công".
  - **Quản lý phiên bản & Lịch sử học liệu (`ContentAuditHistoryPage`):** Backend **chưa có** bảng/API lịch sử phiên bản (`VersionSnapshot`) cho `Course`/`Lesson`/`Vocabulary`/`Grammar`. `content-audit.service.ts` tự tổng hợp `version: 1` từ danh sách hiện tại trên client và lưu snapshot khôi phục trong bộ nhớ RAM.
  - **Admin ↔ Content Manager Route/Policy mismatch:** Frontend guard cho phép `['CONTENT_MANAGER', 'ADMIN']` vào `/management/content-manager/*`, nhưng Backend `PolicyConstants.ContentManagementAccess` chỉ cho phép `CONTENT_MANAGER` (chặn `ADMIN` với `403`). Ngược lại, `AdminLessonEditorPage` và `GrammarTab` có nút điều hướng về `/management/admin/*` khiến `CONTENT_MANAGER` bị route guard chặn.
  - **Lesson Segregation of Duties Deadlock:** `ValidateLessonPublishTransition` cấm tác giả tự duyệt bài của chính mình (`UpdatedByUserId == reviewerUserId`), trong khi `ADMIN` bị chặn khỏi `ContentManagementAccess` — nếu hệ thống chỉ có 1 tài khoản `CONTENT_MANAGER` đang thao tác, không thể tự xuất bản bài học vừa sửa.
  - **Hard Delete `CourseEntity`:** `ContentService.DeleteCourseAsync` chưa kiểm tra `TeachingClass`/`TeachingPackage`/`TeacherCurriculum`/`StudentLessonProgresses` trước khi xóa cứng.

## 3. Các vấn đề cần Product Owner quyết định nghiệp vụ
1. **Quyền của `ADMIN` trên `PolicyConstants.ContentManagementAccess`:** Có bổ sung `RoleConstants.Admin` vào `ContentManagementAccess` hay giữ tách biệt hoàn toàn với Admin?
2. **Segregation of Duties cho `CONTENT_MANAGER`:** Khi chỉ có 1 Content Manager, có cho phép tự xuất bản nội dung hệ thống hay bắt buộc 2 tài khoản `CONTENT_MANAGER` khác nhau / `ADMIN` duyệt?
3. **Version History cho học liệu hệ thống:** Có cần xây dựng bảng `ContentVersionSnapshots` trên Backend cho `Course`/`Lesson`/`Vocabulary`/`Grammar`, hay ẩn/đổi tên `ContentAuditHistoryPage` thành nhật ký trạng thái hiện tại?
4. **Xóa cứng Giáo trình (`DeleteCourseAsync`):** Có cấm xóa cứng và ép chuyển `ARCHIVED` tương tự `DeleteLessonAsync` khi đã có lớp học hoặc tiến độ học viên hay không?
