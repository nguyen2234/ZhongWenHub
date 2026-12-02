# QA Round 2 Integration Review (`anti/admin-qa-fixes-round2` vs `codex/g01-global-integration-completion`)

- **G01 Baseline:** `4b5f312e45a48a1649ec749a2c586a3411999551`
- **QA Round 2:** `a23575d469b31ea5dc9fc1bda4ea25545d999190`

## 1. Cần tích hợp (Chưa có trong G01)
1. **`Backend/src/Data/Persistence/Migrations/20261201000000_IntegrateSupportIntoAdmin.cs`**
   - Sửa tên bảng Identity (`user_roles`, `roles`, `role_claims`, `users` với `uniqueidentifier`) để Migration Up/Down chạy thành công trên SQL Server.
2. **`Backend/tests/ZhongWenHub.IntegrationTests/RbacAuthorizationIntegrationTests.cs`**
   - Cập nhật `Support_Login_IsForbidden_AfterSupportRemoval` (`403 Forbidden`).
3. **`Backend/tests/ZhongWenHub.IntegrationTests/SupportWorkspaceIntegrationTests.cs`**
   - Cập nhật 3 test Support cũ sang dùng `RoleConstants.Admin` và giữ coverage bảo mật `STUDENT`.
4. **Các bản sửa nhỏ A01–A08 trong Round 2:**
   - `AdminDashboardPage.tsx` (bỏ option `SUPPORT`), `UserSummaryStrip.tsx` (`Tổng người dùng`), `AdminUserDetailPage.tsx` (format ngày gói), `AdminRolesPage.tsx` (fix `draftDescriptions` dirty state), `AdminAIManagementView.tsx` (`Base URL` & `Feature Routing` CSS), `AdminSupportRequestsView.tsx` (tiêu đề & reset draft khi `selectedId` đổi gián tiếp).

## 2. Không nên cherry-pick nguyên commit
- `a23575d` có diff trên nhiều file CSS/TSX của Student/Content Manager/Teacher (do nhánh `g01` đã tiếp tục phát triển sau `e35ce7e`), nên **không merge/cherry-pick thẳng** mà chỉ lấy riêng 3 file Backend/Tests + các hunk nhỏ A01–A08 nêu trên để tránh conflict/regression với `g01`.
