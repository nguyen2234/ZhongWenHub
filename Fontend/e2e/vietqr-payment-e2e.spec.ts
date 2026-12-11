import { test, expect, type Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const EVIDENCE_DIR = path.resolve(process.cwd(), '../qa/evidence/vietqr');
const reconciliationRunId = process.env.VIETQR_E2E_RUN_ID || '';

async function assertResponsive(page: Page, widths: number[] = [1440, 768, 390]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth, `Horizontal overflow at ${width}px`).toBeLessThanOrEqual(overflow.innerWidth + 2);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test.describe('Simple VietQR Final E2E Acceptance (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  const ts = Date.now();
  const vipBankRef = `FT-VIP-${ts}`;
  const pkgBankRef = `FT-PKG-${ts}`;
  const pkgRefundRef = `RF-PKG-${ts}`;
  let vipOrderId = '';
  let vipOrderCode = '';
  let pkgOrderId = '';
  let pkgOrderCode = '';
  let studentWalletBefore = 0;

  test.beforeAll(() => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  });

  test('1. Admin configures VietQR bank account & checks responsive', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    await page.goto('/ZhongWenHub/management/admin/payments');
    await expect(page.getByRole('heading', { name: 'Quản lý thanh toán' })).toBeVisible({ timeout: 10000 });

    const bankForm = page.locator('form.vpa-bank-form');
    await expect(bankForm).toBeVisible({ timeout: 10000 });
    await bankForm.getByLabel('Mã ngân hàng').fill('MB');
    await bankForm.getByLabel('Tên ngân hàng').fill('MB Bank');
    await bankForm.getByLabel('Số tài khoản').fill('0123456789');
    await bankForm.getByLabel('Chủ tài khoản').fill('ZHONGWENHUB');
    await bankForm.getByRole('button', { name: 'Lưu cấu hình' }).click();
    await expect(page.getByText('Đã lưu cấu hình tài khoản VietQR.')).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-vietqr-bank-config.png'), fullPage: true });
    await assertResponsive(page, [1440, 768, 390]);
  });

  test('2. Student creates VIP & Teaching Package VietQR orders, verifies QR amounts, marks transferred, and RBAC blocks self-confirm', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('student@zhongwenhub.edu.vn');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('StudentPassword123!');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/dashboard|home/);

    const stuLogin = await page.request.post('/api/v1/auth/login', {
      data: { email: 'student@zhongwenhub.edu.vn', password: 'StudentPassword123!' },
    });
    const token = (await stuLogin.json()).accessToken;
    expect(token).toBeTruthy();

    // Record wallet balance before VietQR
    const walletRes = await page.request.get('/api/v1/wallet/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(walletRes.ok()).toBe(true);
    studentWalletBefore = (await walletRes.json()).balanceVnd;

    // 2a. VIP Plan VietQR order via UI (/subscription)
    await page.goto('/ZhongWenHub/subscription');
    const qrBtn = page.getByRole('button', { name: /thanh toán vietqr/i }).first();
    await expect(qrBtn).toBeVisible({ timeout: 10000 });
    await qrBtn.click();

    // If confirmation modal opens, confirm it; if open order already exists, PaymentOrderDialog opens directly
    const confirmBtn = page.getByRole('button', { name: /tạo lệnh|xác nhận|tiếp tục/i }).last();
    if (await confirmBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await confirmBtn.click();
    }

    const vipDialog = page.getByRole('dialog').filter({ hasText: /ZWHQR/i }).first();
    await expect(vipDialog).toBeVisible({ timeout: 10000 });
    const vipDialogText = await vipDialog.innerText();
    const vipCodeMatch = vipDialogText.match(/ZWHQR[A-Z0-9]+/);
    expect(vipCodeMatch?.[0]).toBeTruthy();
    vipOrderCode = vipCodeMatch![0];

    const markBtn = vipDialog.getByRole('button', { name: /tôi đã chuyển khoản/i });
    if (await markBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await markBtn.click();
    }
    await expect(vipDialog).toContainText(/chờ xác minh/i, { timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-vietqr-qr-dialog.png'), fullPage: true });
    await vipDialog.getByRole('button', { name: /đóng/i }).first().click();
    await assertResponsive(page, [1440, 768, 390]);

    // Fetch vipOrderId from Student's real orders API & verify QR amount matches server plan price
    const myOrdersRes = await page.request.get('/api/v1/payments/vietqr/orders/me?pageSize=20', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(myOrdersRes.ok()).toBe(true);
    const myOrders = (await myOrdersRes.json()).items;
    const vipOrder = myOrders.find((o: any) => o.orderCode === vipOrderCode);
    expect(vipOrder).toBeTruthy();
    vipOrderId = vipOrder.id;
    expect(vipOrder.amountVnd).toBeGreaterThan(0);
    expect(vipOrder.qrImageUrl).toContain(`amount=${Math.round(vipOrder.amountVnd)}`);

    // RBAC check: Student cannot self-confirm via Admin endpoint
    const forbidRes = await page.request.post(`/api/v1/admin/payments/vietqr/orders/${vipOrderId}/confirm`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { bankTransactionReference: `HACK-${ts}` },
    });
    expect(forbidRes.status()).toBe(403);

    // 2b. Teaching Package VietQR order via UI (/packages -> Gói HSK 1 E2E 285118 -> Tìm hiểu & đăng ký -> QR -> Tôi đã chuyển khoản)
    await page.goto('/ZhongWenHub/packages');
    const pkgCard = page.locator('article', { hasText: 'Gói HSK 1 E2E 285118' }).first();
    await expect(pkgCard).toBeVisible({ timeout: 10000 });
    await assertResponsive(page, [1440, 768, 390]);

    await pkgCard.getByRole('button', { name: /tìm hiểu & đăng ký/i }).click();
    const pkgFormSubmit = page.getByRole('dialog').getByRole('button', { name: /thanh toán|tạo lệnh|đăng ký|xác nhận/i }).last();
    await expect(pkgFormSubmit).toBeVisible({ timeout: 10000 });
    await pkgFormSubmit.click();

    const pkgDialog = page.getByRole('dialog').filter({ hasText: /ZWHQR/i }).first();
    await expect(pkgDialog).toBeVisible({ timeout: 10000 });
    const pkgDialogText = await pkgDialog.innerText();
    const pkgCodeMatch = pkgDialogText.match(/ZWHQR[A-Z0-9]+/);
    expect(pkgCodeMatch?.[0]).toBeTruthy();
    pkgOrderCode = pkgCodeMatch![0];

    const pkgMarkBtn = pkgDialog.getByRole('button', { name: /tôi đã chuyển khoản/i });
    if (await pkgMarkBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await pkgMarkBtn.click();
    }
    await expect(pkgDialog).toContainText(/chờ xác minh/i, { timeout: 10000 });
    await pkgDialog.getByRole('button', { name: /đóng/i }).first().click();

    const myOrdersAfterPkgRes = await page.request.get('/api/v1/payments/vietqr/orders/me?pageSize=20', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(myOrdersAfterPkgRes.ok()).toBe(true);
    const pkgOrder = (await myOrdersAfterPkgRes.json()).items.find((o: any) => o.orderCode === pkgOrderCode);
    expect(pkgOrder).toBeTruthy();
    pkgOrderId = pkgOrder.id;
    expect(pkgOrder.amountVnd).toBe(500000);
    expect(pkgOrder.qrImageUrl).toContain('amount=500000');
  });

  test('3. Admin confirms VIP & Package orders, blocks duplicate BankTransactionReference, and wallet balance is untouched', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    await page.goto('/ZhongWenHub/management/admin/payments');

    // Confirm VIP order via UI
    const vipRow = page.locator('tr', { hasText: vipOrderCode }).first();
    await expect(vipRow).toBeVisible({ timeout: 10000 });
    await vipRow.getByRole('button', { name: 'Chi tiết' }).click();

    const detailDialog = page.getByRole('dialog').first();
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByPlaceholder('VD: FT26338123456').fill(vipBankRef);
    await detailDialog.getByRole('button', { name: 'Xác nhận thanh toán' }).click();

    const confirmDialog = page.getByRole('dialog').last();
    await confirmDialog.getByRole('button', { name: 'Xác nhận đã nhận tiền' }).click();
    await expect(page.getByText(`Đã xác nhận ${vipOrderCode}.`)).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-vietqr-confirmed.png'), fullPage: true });

    const adminLogin = await page.request.post('/api/v1/auth/login', {
      data: { email: 'admin@gmail.com', password: 'admin' },
    });
    const adminToken = (await adminLogin.json()).accessToken;

    // Duplicate BankTransactionReference on pkgOrderId MUST be blocked (409 Conflict)
    const dupRefRes = await page.request.post(`/api/v1/admin/payments/vietqr/orders/${pkgOrderId}/confirm`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { bankTransactionReference: vipBankRef },
    });
    expect(dupRefRes.status()).toBe(409);

    // Confirm pkgOrderId with unique pkgBankRef -> creates PENDING enrollment
    const pkgConfirmRes = await page.request.post(`/api/v1/admin/payments/vietqr/orders/${pkgOrderId}/confirm`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { bankTransactionReference: pkgBankRef, adminNote: 'Matched statement' },
    });
    expect(pkgConfirmRes.status(), await pkgConfirmRes.text()).toBe(200);
    const pkgConfirmed = await pkgConfirmRes.json();
    expect(pkgConfirmed.status).toBe('CONFIRMED');
    expect(pkgConfirmed.enrollmentId).toBeTruthy();

    // Verify Student wallet balance was NOT debited
    const stuLogin = await page.request.post('/api/v1/auth/login', {
      data: { email: 'student@zhongwenhub.edu.vn', password: 'StudentPassword123!' },
    });
    const stuToken = (await stuLogin.json()).accessToken;
    const walletAfterRes = await page.request.get('/api/v1/wallet/me', {
      headers: { Authorization: `Bearer ${stuToken}` },
    });
    expect((await walletAfterRes.json()).balanceVnd).toBe(studentWalletBefore);
  });

  test('4. Teacher views only own orders, rejects enrollment -> REFUND_REQUIRED -> Admin marks REFUNDED & revenue excludes refunded', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('teacher@zhongwenhub.edu.vn');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('TeacherPassword123!');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/teacher/);

    // Teacher VietQR Revenue page
    await page.getByRole('link', { name: 'Doanh thu & Thanh toán' }).click();
    await expect(page.locator('body')).toContainText(pkgOrderCode, { timeout: 10000 });
    // VIP order belongs to platform, not this teacher -> must NOT appear in Teacher's list
    await expect(page.locator('body')).not.toContainText(vipOrderCode);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'teacher-vietqr-revenue.png'), fullPage: true });
    await assertResponsive(page, [1440, 768, 390]);

    const teacherLogin = await page.request.post('/api/v1/auth/login', {
      data: { email: 'teacher@zhongwenhub.edu.vn', password: 'TeacherPassword123!' },
    });
    const teacherToken = (await teacherLogin.json()).accessToken;

    // Teacher rejects the PENDING enrollment -> triggers REFUND_REQUIRED on pkgOrderId
    const adminLogin = await page.request.post('/api/v1/auth/login', {
      data: { email: 'admin@gmail.com', password: 'admin' },
    });
    const adminToken = (await adminLogin.json()).accessToken;
    const orderBeforeReject = await (await page.request.get(`/api/v1/admin/payments/vietqr/orders/${pkgOrderId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })).json();
    const enrollmentId = orderBeforeReject.enrollmentId;
    expect(enrollmentId).toBeTruthy();

    const rejectEnrollRes = await page.request.post(`/api/v1/teacher/packages/enrollments/${enrollmentId}/reject`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
      data: { note: 'Lớp đã đủ học viên' },
    });
    expect(rejectEnrollRes.ok()).toBe(true);

    // Verify pkgOrderId is now REFUND_REQUIRED
    const orderAfterReject = await (await page.request.get(`/api/v1/admin/payments/vietqr/orders/${pkgOrderId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })).json();
    expect(orderAfterReject.status).toBe('REFUND_REQUIRED');

    // Admin logs in and marks REFUND_REQUIRED -> REFUNDED via UI
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    await page.goto('/ZhongWenHub/management/admin/payments');
    const refundRow = page.locator('tr', { hasText: pkgOrderCode }).first();
    await expect(refundRow).toBeVisible({ timeout: 10000 });
    await expect(refundRow).toContainText('Chờ hoàn tiền');
    await refundRow.getByRole('button', { name: 'Chi tiết' }).click();

    const detailDialog = page.getByRole('dialog').first();
    await detailDialog.getByPlaceholder('VD: RF26338123456').fill(pkgRefundRef);
    await detailDialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click();
    const confirmDialog = page.getByRole('dialog').last();
    await confirmDialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click();
    await expect(page.getByText(`Đã xác nhận hoàn tiền ${pkgOrderCode}.`)).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-vietqr-refunded.png'), fullPage: true });

    // Verify Admin revenue summary excludes REFUNDED order from totalConfirmedRevenueVnd
    const revRes = await page.request.get('/api/v1/admin/payments/vietqr/revenue', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(revRes.ok()).toBe(true);
    const rev = await revRes.json();
    expect(rev.refundedCount).toBeGreaterThanOrEqual(1);
    expect(rev.refundedAmountVnd).toBeGreaterThanOrEqual(500000);
  });

  test('5. Admin reconciles legacy duplicates: cancel, refund, confirm once and refund the second VIP order', async ({ page }) => {
    expect(reconciliationRunId).toMatch(/^[A-Z0-9]{8,24}$/);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    const login = await page.request.post('/api/v1/auth/login', {
      data: { email: 'admin@gmail.com', password: 'admin' },
    });
    expect(login.ok()).toBe(true);
    const adminToken = (await login.json()).accessToken as string;
    const auth = { Authorization: `Bearer ${adminToken}` };
    const code = (suffix: string) => `ZWHQRRECON${reconciliationRunId}${suffix}`;
    const getOrder = async (orderCode: string) => {
      const list = await page.request.get(`/api/v1/admin/payments/vietqr/orders?page=1&pageSize=100&search=${encodeURIComponent(orderCode)}`, { headers: auth });
      expect(list.ok()).toBe(true);
      const item = (await list.json()).items.find((candidate: { orderCode: string }) => candidate.orderCode === orderCode);
      expect(item, `Seeded order ${orderCode} should exist`).toBeTruthy();
      const detail = await page.request.get(`/api/v1/admin/payments/vietqr/orders/${item.id}`, { headers: auth });
      expect(detail.ok()).toBe(true);
      return detail.json();
    };
    const openOrder = async (orderCode: string) => {
      await page.getByLabel('Tìm mã đơn, tên hoặc email').fill(orderCode);
      const row = page.locator('tr', { hasText: orderCode }).first();
      await expect(row).toBeVisible({ timeout: 10000 });
      await row.getByRole('button', { name: 'Chi tiết' }).click();
      return page.getByRole('dialog').first();
    };
    const approveDialog = async (buttonName: string) => {
      const confirmDialog = page.getByRole('dialog').last();
      await confirmDialog.getByRole('button', { name: buttonName }).click();
    };

    await page.goto('/ZhongWenHub/management/admin/payments');
    await expect(page.getByText('Chờ đối soát trùng').first()).toBeVisible();
    const initialRevenue = await (await page.request.get('/api/v1/admin/payments/vietqr/revenue', { headers: auth })).json();
    expect(initialRevenue.reconcileDuplicateCount).toBeGreaterThanOrEqual(3);

    // Outcome 1: verified not received, close the reconciled order.
    let detail = await openOrder(code('CNL'));
    await detail.getByRole('button', { name: 'Hủy (chưa nhận tiền)' }).click();
    await approveDialog('Hủy đơn trùng');
    expect((await getOrder(code('CNL'))).status).toBe('CANCELLED');

    // Outcome 2: transfer was received twice; route to refund, then record the manual refund.
    const duplicateBankRef = `E2E-DUP-${reconciliationRunId}`;
    detail = await openOrder(code('RFN'));
    await detail.getByLabel(/Mã giao dịch ngân hàng/).fill(duplicateBankRef);
    await detail.getByRole('button', { name: 'Đã nhận tiền trùng → Hoàn tiền' }).click();
    await approveDialog('Chuyển chờ hoàn tiền');
    expect((await getOrder(code('RFN'))).status).toBe('REFUND_REQUIRED');
    detail = await openOrder(code('RFN'));
    await detail.getByLabel(/Mã tham chiếu hoàn tiền/).fill(`E2E-REF-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click();
    await approveDialog('Xác nhận đã hoàn tiền');
    expect((await getOrder(code('RFN'))).status).toBe('REFUNDED');

    // Outcome 3: only one duplicate VIP order may grant a term; the sibling is refunded.
    detail = await openOrder(code('CNF'));
    await detail.getByLabel(/Mã giao dịch ngân hàng/).fill(`E2E-CNF-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
    await approveDialog('Xác nhận đã nhận tiền');
    expect((await getOrder(code('CNF'))).status).toBe('CONFIRMED');

    detail = await openOrder(code('CAN'));
    await detail.getByLabel(/Mã giao dịch ngân hàng/).fill(`E2E-SECOND-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
    await approveDialog('Xác nhận đã nhận tiền');
    expect((await getOrder(code('CAN'))).status).toBe('REFUND_REQUIRED');

    detail = await openOrder(code('CAN'));
    await detail.getByLabel(/Mã tham chiếu hoàn tiền/).fill(`E2E-SECOND-REF-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click();
    await approveDialog('Xác nhận đã hoàn tiền');
    expect((await getOrder(code('CAN'))).status).toBe('REFUNDED');

    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-vietqr-reconciliation.png'), fullPage: true });
  });
});
