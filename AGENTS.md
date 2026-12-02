# ZhongWenHub — Agent & Workspace Rules

## 1. Single Workspace Policy
- **Workspace duy nhất:** `D:\ZhongWenHub`
- Quản lý tính năng bằng **Git branch**; **KHÔNG** tạo thêm Git worktree hoặc clone mới.
- Codex Local và Antigravity sử dụng chung `D:\ZhongWenHub` luân phiên; Codex Cloud làm việc độc lập trên GitHub.
- Không tự ý merge vào `main` khi chưa được người dùng xác nhận.

## 2. Vai trò
- **Codex:** Chủ động thực hiện Vibe Coding / triển khai tính năng theo yêu cầu.
- **Antigravity:** Thực hiện QA độc lập, kiểm thử, xác minh tích hợp và báo cáo trực tiếp trong chat (không tự động tạo thêm file `.md` báo cáo sau mỗi nhiệm vụ).
- Không tự động kích hoạt agent loop; không đọc lại báo cáo lịch sử khi không cần thiết.

## 3. An toàn Code & Database
- **Bảo toàn Backend và business logic:** Không thay đổi API contract hoặc nghiệp vụ khi làm UI/Frontend trừ khi được yêu cầu tường minh.
- **`ZhongWenHub_Dev` & Production:** Tuyệt đối **Zero-Write** trong quá trình kiểm thử (không chạy integration test, E2E, auto-migration, seed hay ghi dữ liệu lên `ZhongWenHub_Dev`).
- Integration test (`Backend/tests/ZhongWenHub.IntegrationTests`) và E2E chỉ chạy trên `ZhongWenHub_Test`.
- Không đưa secrets, `.env` hoặc API keys lên GitHub.

## 4. Kiểm tra nhanh
- **Frontend:** `cd Fontend && bun run lint && bun run build && bun test src/tests`
- **Backend:** `dotnet test Backend/tests/ZhongWenHub.UnitTests/ZhongWenHub.UnitTests.csproj`

## 5. Brand UI Direction
- Toàn bộ chức năng và mọi role dùng nhận diện Light & Friendly Burgundy của ZhongWenHub.
- Màu bắt buộc: primary #641C2B, primary dark #48121E, secondary #863447, accent background #F7EDF0, app background #FAF9F7, surface #FFFFFF, text #292527, muted #777176, border #E8E2E4.
- Không dùng đỏ tươi #E60012 làm màu thương hiệu và không dùng các mảng nền xanh đen hoặc nền tối lớn.

