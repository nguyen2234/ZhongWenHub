# CONTENT MANAGER — REMEDIATION & FIX PLAN

## Lộ trình sửa lỗi đề xuất (theo Severity & Dependency)

### `CM-FIX-01` (P1 — Auth & RBAC Alignment)
- **Phạm vi:** `CM-BUG-01`, `CM-BUG-02`
- **Hành động:**
  - Xác nhận với Product Owner: bổ sung `RoleConstants.Admin` vào `PolicyConstants.ContentManagementAccess` (hoặc giới hạn `management.routes.tsx` chỉ cho `CONTENT_MANAGER` nếu Admin không trực tiếp thao tác nội dung).
  - Nếu cho phép Admin cùng duyệt nội dung, giữ nguyên Segregation of Duties cho tác giả `CONTENT_MANAGER` và cho phép `ADMIN` (hoặc một `CONTENT_MANAGER` khác) phê duyệt xuất bản bài học.
- **Regression scope:** RBAC unit tests, `LessonPublicationWorkflowTests`, `ExamServiceTests`.

### `CM-FIX-02` (P1 — Course Delete & Data Integrity Guard)
- **Phạm vi:** `CM-BUG-04`
- **Hành động:**
  - Cập nhật `ContentService.DeleteCourseAsync` (và `DeleteUnitAsync`) kiểm tra `TeachingClasses`, `TeachingPackages`, `TeacherCurricula` và `StudentLessonProgresses`; từ chối xóa cứng (`InvalidOperationException` -> HTTP 400/409) và yêu cầu chuyển `ARCHIVED`.
- **Regression scope:** `ContentService` unit tests, `CurriculumCreationRulesTests`.

### `CM-FIX-03` (P1/P2 — Version History & Quality Metrics Grounding)
- **Phạm vi:** `CM-BUG-03`, `CM-BUG-06`, `CM-BUG-07`
- **Hành động:**
  - Thêm endpoint thống kê tổng hợp `/api/v1/content/quality-stats` trả số liệu thật toàn kho (không sample `pageSize=100`, bỏ hardcode `94.6%`).
  - Quyết định nghiệp vụ: xây dựng bảng/API `ContentVersionSnapshots` trên Backend hoặc đổi `ContentAuditHistoryPage` sang nhật ký kiểm duyệt read-only (bỏ giả lập `restoreVersion` trong RAM).
- **Regression scope:** `content-manager-workspace.test.ts`, `auth-hardening.test.ts`.

### `CM-FIX-04` (P2/P3 — Content Manager Frontend Navigation & Lint Cleanup)
- **Phạm vi:** `CM-BUG-05`, `CM-BUG-08`
- **Hành động:**
  - Sửa `AdminLessonEditorPage.tsx` và `GrammarTab.tsx` để điều hướng theo `isContentManager` (`/management/content-manager/grammar`, `/management/content-manager/question-bank`) thay vì `/management/admin/*`.
  - Dọn warning `exhaustive-deps` / `set-state-in-effect` trong các trang `content-manager`.
- **Dependencies:** Độc lập với `CM-FIX-01..03`, có thể giao Codex Cloud sau khi chốt `CM-FIX-01`.
