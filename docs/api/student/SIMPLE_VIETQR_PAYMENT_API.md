# Simple VietQR Payment API Contract (for Codex Cloud Frontend)

- **Branch:** `feat/simple-vietqr-payment`
- **Migration:** `20261204140622_AddSimpleVietQrPayment` (`vietqr_payment_orders` table)
- **Scope:** Manual VietQR bank transfer + Admin statement verification (no webhook, no payOS, no commission, no withdrawal).

## 1. Student Endpoints (`StudentAccess`)
- `GET /api/v1/payments/vietqr/bank-config` (Authenticated)
  - Response: `{ bankCode, bankName, accountNumber, accountHolder, qrTemplate, isConfigured }`
- `POST /api/v1/payments/vietqr/orders`
  - Body: `{ targetType: "VIP_PLAN" | "TEACHING_PACKAGE", targetId: string, studentNote?: string }`
  - Note: Server computes `amountVnd` from `SubscriptionPlan.PriceVnd` or `TeachingPackage.FeeVnd` and generates unique `orderCode` + `qrImageUrl`.
  - Response (`201 Created`): `VietQrOrderDto`
- `POST /api/v1/payments/vietqr/orders/{orderId}/mark-transferred`
  - Body: `{ studentNote?: string }`
  - Effect: Sets `status = "AWAITING_VERIFICATION"` and `studentTransferredAt`.
- `GET /api/v1/payments/vietqr/orders/me?page=1&pageSize=20&status=`
  - Response: `PagedResponse<VietQrOrderDto>`
- `GET /api/v1/payments/vietqr/orders/me/{orderId}`
  - Response: `VietQrOrderDto`

## 2. Admin Endpoints (`AdminAccess`)
- `GET /api/v1/admin/payments/vietqr/bank-config`
- `PUT /api/v1/admin/payments/vietqr/bank-config`
  - Body: `{ bankCode, bankName, accountNumber, accountHolder, qrTemplate? }`
- `GET /api/v1/admin/payments/vietqr/orders?page=1&pageSize=20&status=&targetType=&search=`
- `GET /api/v1/admin/payments/vietqr/orders/{orderId}`
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/confirm`
  - Body: `{ bankTransactionReference: string, adminNote?: string }` (`bankTransactionReference` is required and unique across all orders)
  - Effect: Marks `CONFIRMED` (400 if `bankTransactionReference` missing, 409 if already reviewed or duplicate `bankTransactionReference`), activates VIP or creates `PENDING` `TeachingPackageEnrollment`, records `Amount = 0` `WalletTransaction` (`VIETQR_VIP_PAYMENT` / `VIETQR_PACKAGE_PAYMENT`) + `AuthAuditRecord`.
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/reject`
  - Body: `{ adminNote?: string }`
- `POST /api/v1/admin/payments/vietqr/orders/{orderId}/refund`
  - Body: `{ refundReference: string, refundNote?: string }` (`refundReference` is required and unique; only allowed when `status == "REFUND_REQUIRED"`, e.g. after Teacher rejects a paid enrollment)
  - Effect: Marks `REFUNDED`, records `refundedByAdminId`, `refundedAt`, `refundReference`, and `AuthAuditRecord`.
- `GET /api/v1/admin/payments/vietqr/revenue`
  - Response: `{ totalConfirmedRevenueVnd, confirmedOrdersCount, awaitingVerificationCount, pendingCount, rejectedCount, refundRequiredCount, refundRequiredAmountVnd, refundedCount, refundedAmountVnd, vipRevenueVnd, teachingPackageRevenueVnd }` (Note: `totalConfirmedRevenueVnd` excludes `REFUND_REQUIRED` and `REFUNDED` orders)

## 3. Teacher Endpoints (`TeacherAccess`)
- `GET /api/v1/teacher/payments/vietqr/orders?page=1&pageSize=20&status=`
  - Scoped to `TEACHING_PACKAGE` orders where `teacherId == currentUserId`.
- `GET /api/v1/teacher/payments/vietqr/revenue`
  - Scoped to `TEACHING_PACKAGE` revenue where `teacherId == currentUserId`.
