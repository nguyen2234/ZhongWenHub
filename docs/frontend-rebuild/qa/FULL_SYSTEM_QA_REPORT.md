# Full System Visual & Functional QA Report — ZhongWenHub

- **Baseline Branch:** `origin/codex/g01-global-integration-completion`
- **Baseline Commit:** `4b5f312e45a48a1649ec749a2c586a3411999551`
- **QA Branch:** `anti/full-system-visual-qa`
- **Mode:** Independent QA Only (Read-only Application Source)
- **Overall Release Readiness:** **NOT READY FOR RELEASE** (Còn các lỗi P1 nghiêm trọng về layout/contrast tại Admin A10/A11, Content Manager C06/C08–C11, Teacher mobile tables, và chưa tích hợp các bản sửa Migration/RBAC/Integration Tests từ `anti/admin-qa-fixes-round2`).

---

## 1. Technical Baseline (Q00)
- `bun run lint`: **PASS** (`0 errors`, `190 warnings`).
- `bun run build` (`tsc -b && vite build`): **PASS** (`3.69s`).
- Backend & DB: Chạy trên `ZhongWenHub_Test` (`ASPNETCORE_ENVIRONMENT=Testing`), giữ nguyên Zero-Write cho `ZhongWenHub_Dev`.

---

## 2. Summary by Role

| Group | Scope | Status | Key Findings |
|---|---|---|---|
| **Q01** | Admin A00–A12 | **PASS WITH FINDINGS** | A00–A08 ổn định; **A10** input số tràn viền card ở `1440px` & `390px`; **A11** vẫn còn lỗi tràn bảng `1280px` (`A11-QA-001`) & mobile thiếu `data-label`/cắt email (`A11-QA-002`); **A09** double chevron `<select>` & sticky footer đè nhẹ. |
| **Q02** | Content Manager C00–C11 | **FAIL (Visual/Contrast)** | C00/C01/C03 đẹp, nhưng **C08–C11** lỗi tương phản nghiêm trọng (chữ `h1` trắng trên nền cam nhạt); **C06** 4 KPI cards xếp dọc 1 cột; **C02** bảng tràn lề phải; nested `<main>` trong shell. |
| **Q03** | Teacher T00–T10 | **PASS WITH FINDINGS** | Dashboard & Classes tốt; **T02/T04/T05** bảng tràn ngang trên mobile `390px` (`746px–1062px`); breadcrumb kẹt ở `Quản trị TEACHER / Tổng quan / Dashboard`; Calendar nút `+ Tạo tiết học` tương phản thấp; Packages dùng màu tím cũ (`#4F46E5`). |
| **Q04** | Student S00–S14 | **PASS** (minor UX) | Toàn bộ 13 routes đều **FULL REDESIGN**, 0 tràn ngang trên `1440px` & `390px`. Lưu ý nhỏ: nút nổi `Hỏi AI` đè lên góc card/footer; `/learning-path` & `/vocabulary` thiếu `<h1>`; `/homework` active 2 mục sidebar; 3 trang dùng màu tím thay vì đỏ thương hiệu. |
| **Q05** | Shared Auth F01 | **PASS** (minor UX) | `/login`, `/register`, `/forgot-password` sắc nét, 0 tràn ngang. Lưu ý nhỏ: `/forgot-password` hiện nút nổi `Hỏi AI` không cần thiết. |
| **Q06** | Cross-role Integration | **PASS WITH FINDINGS** | Chuyển cổng `PortalSwitcher` hoạt động mượt; `401` pre-login noise ở `/login` & `/register` khi shell gọi API trước khi xác thực. |
| **Q07** | QA Round 2 Diff | **PENDING INTEGRATION** | `anti/admin-qa-fixes-round2` (`a23575d`) chứa các bản sửa Migration `IntegrateSupportIntoAdmin.cs`, 4 Support Integration Tests, và các fix nhỏ A01–A08 chưa có trong `4b5f312`. |

---

## 3. Top Priority Findings (P1)
1. **FS-QA-001 (P1 — Admin A10):** Input số trong 3 card gói VIP tràn khỏi viền phải card ở cả `1440×900` và `390×844`.
2. **FS-QA-002 (P1 — Admin A11):** Bảng tràn ngang tại `1280×800` che cột `TRẠNG THÁI`, và card mobile `390×844` thiếu `data-label` + cắt email.
3. **FS-QA-003 (P1 — Content Manager C08–C11):** Chữ `<h1>` và subtitle màu trắng trên nền banner cam nhạt gần như không đọc được (lỗi contrast nghiêm trọng).
4. **FS-QA-004 (P1 — Content Manager C06):** 4 KPI cards ở `/management/content-manager/exams` xếp dọc thành 4 hàng full-width thay vì lưới 4 cột.
5. **FS-QA-005 (P1 — Content Manager C02):** Bảng `Từ vựng` tràn lề phải `main` (`1194px` > `1160px`), che cột `Thao tác`.
6. **FS-QA-006 (P1 — Teacher T02/T04/T05):** Bảng tại `/lessons`, `/grading`, `/students` tràn ngang trên mobile `390×844` (`746px–1062px` trong `375px`).
7. **FS-QA-007 (P1 — Backend/Migration):** Các bản sửa Migration `IntegrateSupportIntoAdmin.cs` (tên bảng `user_roles`/`roles`) và 4 Support Integration Tests từ `anti/admin-qa-fixes-round2` chưa được tích hợp vào `g01`.
