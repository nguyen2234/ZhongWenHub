# A11 — Admin Teaching Packages UI Review Report

- **Tested source branch:** `origin/codex/a11-admin-teaching-packages`
- **Tested source commit:** `39d5c8376cdb341eac1edf07631e4c893170fbe8`
- **QA branch:** `anti/a11-admin-teaching-packages-review`
- **Route:** `/management/admin/teaching-packages`
- **Verdict:** **PASS WITH FINDINGS** (Chức năng API & cập nhật trạng thái hoạt động đúng; có lỗi responsive ở Laptop `1280×800`, Mobile `390×844` và thiếu 4 statistics cards theo spec A11).

---

## 1. Responsive QA Summary

| Viewport | Page Overflow | Table / Card Layout | Header & Filters | Evidence |
|---|---|---|---|---|
| **Desktop (`1440×900`)** | None | 7 cột hiển thị đủ, không cuộn ngang. Thiếu hero banner & 4 stats cards. | Portal switcher & tên Admin bị cắt `...`. | `docs/frontend-rebuild/qa/evidence/a11/a11_desktop_1440.png` |
| **Laptop (`1280×800`)** | None | **FAIL:** Bảng (`977.06px`) tràn container (`845.6px`), che mất cột `TRẠNG THÁI` & nửa cột `ĐĂNG KÝ`. | Portal switcher & tên Admin bị cắt `...`. | `docs/frontend-rebuild/qa/evidence/a11/a11_laptop_1280.png` |
| **Tablet (`768×1024`)** | None | Bảng (`977.06px`) cuộn ngang trong card (`668.18px`). | 4 filter pills & drawer A00 hoạt động tốt. | `docs/frontend-rebuild/qa/evidence/a11/a11_tablet_768.png`, `a11_tablet_768_drawer.png` |
| **Mobile (`390×844`)** | None (`375.2px <= 390px`) | **FAIL:** Card mobile thiếu `data-label`, giá trị căn phải bỏ trống bên trái; email giáo viên bị cắt; touch target `<select>` chỉ `30px`. | Filter pills `35.6px` (< 44px), `ARCHIVED` xuống dòng 2. | `docs/frontend-rebuild/qa/evidence/a11/a11_mobile_390.png` |

---

## 2. Functional QA Summary (at `1440×900` on `ZhongWenHub_Test`)

- **Initial Load & Refresh (`GET /api/v1/admin/operations/teaching-packages`):** **PASS** (`HTTP 200 OK`, 4 gói `DRAFT`).
- **Status Filters (`ALL`, `DRAFT`, `PUBLISHED`, `ARCHIVED`):** **PASS (Client-side)** — Lọc đúng số lượng, nhưng counter tổng luôn giữ `4` và empty state của tab lọc dùng chung câu `"Chưa có gói dạy học nào được giáo viên tạo trên hệ thống."`.
- **Status Mutation (`PATCH /api/v1/admin/operations/teaching-packages/:id/status`):** **PASS** — Đã test chuyển `DRAFT` → `PUBLISHED` (`HTTP 200 OK`), kiểm tra đồng bộ UI + `Làm mới`, và chuyển lại `PUBLISHED` → `DRAFT` (`HTTP 200 OK`).
- **Console / Network Errors on A11:** `0` console errors, `0` failed network requests.
- **Not Tested:** Error state (mất mạng/HTTP 500) chưa giả lập trên trình duyệt.

---

## 3. Findings Summary

| ID | Severity | Category | Type | Title |
|---|---|---|---|---|
| `A11-QA-001` | P1 | Responsive | CONFIRMED BUG | Bảng tràn ngang tại Laptop `1280×800`, che khuất cột `TRẠNG THÁI` và `ĐĂNG KÝ` |
| `A11-QA-002` | P1 | Responsive / UI | CONFIRMED BUG | Card Mobile (`390×844`) thiếu nhãn trường (`data-label`), cắt email giáo viên và vỡ bố cục số đăng ký |
| `A11-QA-003` | P2 | UI / Design | DESIGN INCONSISTENCY | Thiếu 4 statistics cards và dùng `<select>` thô thay cho badge trạng thái |
| `A11-QA-004` | P2 | UX / Accessibility | UX IMPROVEMENT | Touch targets dưới `44×44px` trên Mobile (`<select>` 30px, filter pills 35.6px) |
| `A11-QA-005` | P3 | UX | UX IMPROVEMENT | Empty state khi lọc tab trống không phân biệt với hệ thống chưa có gói nào |
