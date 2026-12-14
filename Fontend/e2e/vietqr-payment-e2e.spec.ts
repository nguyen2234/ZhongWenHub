import { test, expect, type Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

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

test.describe('Simple VietQR Final E2E Acceptance (isolated MigrationVerify)', () => {
  test.describe.configure({ mode: 'serial' });

  test('0. refuses shared or primary database before any payment fixture writes', async ({ request }) => {
    const environment = await verifyTestDatabaseOrThrow(request);
    expect(environment.isTestDatabase).toBe(true);
    expect(environment.databaseName).toMatch(/^ZhongWenHub_MigrationVerify_[0-9a-f]{32}$/i);
  });

  const ts = Date.now();
  const vipBankRef = `FT-VIP-${ts}`;
  const pkgBankRef = `FT-PKG-${ts}`;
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
    await page.getByLabel(/email/i).fill(testCredentials.admin.email);
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(testCredentials.admin.password());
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
    await page.getByLabel(/email/i).fill(testCredentials.student.email);
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(testCredentials.student.password());
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/dashboard|home/);

    const stuLogin = await page.request.post('/api/v1/auth/login', {
      data: { email: testCredentials.student.email, password: testCredentials.student.password() },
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

    // 2b. Use the approved paid sandbox package already visible in the isolated QA catalog.
    await page.goto('/ZhongWenHub/packages');
    const pkgCard = page.locator('article', { hasText: 'KH39 E2E Paid Sandbox' }).first();
    await expect(pkgCard).toBeVisible({ timeout: 10000 });
    await assertResponsive(page, [1440, 768, 390]);

    await pkgCard.getByRole('button', { name: 'Xem chương trình' }).click();
    const packageDetails = page.getByRole('dialog').filter({ hasText: 'KH39 E2E Paid Sandbox' }).first();
    await expect(packageDetails.getByRole('button', { name: /thanh toán vietqr/i })).toBeVisible({ timeout: 10000 });
    await packageDetails.getByRole('button', { name: /thanh toán vietqr/i }).click();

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
    expect(pkgOrder.amountVnd).toBe(100000);
    expect(pkgOrder.qrImageUrl).toContain('amount=100000');
  });

  test('3. Admin confirms VIP & Package orders, blocks duplicate BankTransactionReference, and wallet balance is untouched', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill(testCredentials.admin.email);
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(testCredentials.admin.password());
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    await page.goto('/ZhongWenHub/management/admin/payments');

    // Confirm VIP order via UI
    await page.getByLabel('Tìm mã đơn, tên hoặc email').fill(vipOrderCode);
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
      data: { email: testCredentials.admin.email, password: testCredentials.admin.password() },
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
      data: { email: testCredentials.student.email, password: testCredentials.student.password() },
    });
    const stuToken = (await stuLogin.json()).accessToken;
    const walletAfterRes = await page.request.get('/api/v1/wallet/me', {
      headers: { Authorization: `Bearer ${stuToken}` },
    });
    expect((await walletAfterRes.json()).balanceVnd).toBe(studentWalletBefore);
  });

  test('4. Teacher sees own revenue and Student sees the confirmed course enrollment', async ({ page, browser }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill(testCredentials.teacher.email);
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(testCredentials.teacher.password());
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/teacher/);

    // Teacher VietQR Revenue page
    await page.goto('/ZhongWenHub/management/teacher/payments');
    await expect(page.getByRole('heading', { name: 'Doanh thu & thanh toán' })).toBeVisible({ timeout: 10000 });
    await expect(page.locator('body')).toContainText(pkgOrderCode, { timeout: 10000 });
    // VIP order belongs to platform, not this teacher -> must NOT appear in Teacher's list
    await expect(page.locator('body')).not.toContainText(vipOrderCode);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'teacher-vietqr-revenue.png'), fullPage: true });
    await assertResponsive(page, [1440, 768, 390]);

    // Verify the resulting enrollment in the real Student package workflow.
    const studentContext = await browser.newContext({ baseURL: process.env.PLAYWRIGHT_BASE_URL });
    try {
      const studentPage = await studentContext.newPage();
      await studentPage.goto('/ZhongWenHub/login');
      await studentPage.getByLabel(/email/i).fill(testCredentials.student.email);
      await studentPage.getByRole('textbox', { name: 'Mật khẩu' }).fill(testCredentials.student.password());
      await studentPage.getByRole('button', { name: /đăng nhập/i }).click();
      // Student accounts land on the learner home route (`/`), unlike staff
      // accounts that land under `/management/...`.
      try {
        await studentPage.waitForURL(/\/ZhongWenHub\/(?:dashboard)?$/i, { timeout: 8000 });
      } catch (error) {
        throw error;
      }
      await studentPage.goto('/ZhongWenHub/packages');
      const paidPackage = studentPage.locator('.package-card', { hasText: 'KH39 E2E Paid Sandbox' });
      await expect(paidPackage).toBeVisible({ timeout: 10000 });
      await paidPackage.getByRole('button', { name: 'Xem chương trình' }).click();
      const packageDialog = studentPage.getByRole('dialog').filter({ hasText: 'KH39 E2E Paid Sandbox' });
      await expect(packageDialog.locator('.package-enrolled-state')).toContainText('Đã được chấp thuận');
    } finally {
      await studentContext.close();
    }
  });

  test('5. Admin reconciles legacy duplicates: cancel, refund, confirm once and refund the second VIP order', async ({ page }) => {
    // This scenario exercises six real admin decisions and waits for the UI to
    // reload after each one; keep assertion timeouts short while allowing the
    // complete reconciliation workflow to finish on a cold isolated SQL DB.
    test.setTimeout(120000);
    expect(reconciliationRunId).toMatch(/^[A-Z0-9]{8,24}$/);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill(testCredentials.admin.email);
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill(testCredentials.admin.password());
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    const login = await page.request.post('/api/v1/auth/login', {
      data: { email: testCredentials.admin.email, password: testCredentials.admin.password() },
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
    const expectOrderStatus = async (orderCode: string, status: string) => {
      await expect.poll(async () => (await getOrder(orderCode)).status, { timeout: 10000 }).toBe(status);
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
    await expectOrderStatus(code('CNL'), 'CANCELLED');

    // Outcome 2: transfer was received twice; route to refund, then record the manual refund.
    const duplicateBankRef = `E2E-DUP-${reconciliationRunId}`;
    detail = await openOrder(code('RFN'));
    await detail.getByLabel(/Mã giao dịch ngân hàng/).fill(duplicateBankRef);
    await detail.getByRole('button', { name: 'Đã nhận tiền trùng → Hoàn tiền' }).click();
    await approveDialog('Chuyển chờ hoàn tiền');
    await expectOrderStatus(code('RFN'), 'REFUND_REQUIRED');
    detail = await openOrder(code('RFN'));
    await detail.getByLabel(/Mã tham chiếu hoàn tiền/).fill(`E2E-REF-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click();
    await approveDialog('Xác nhận đã hoàn tiền');
    await expectOrderStatus(code('RFN'), 'REFUNDED');

    // Outcome 3: only one duplicate VIP order may grant a term; the sibling is refunded.
    detail = await openOrder(code('CNF'));
    await detail.getByLabel(/Mã giao dịch ngân hàng/).fill(`E2E-CNF-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
    await approveDialog('Xác nhận đã nhận tiền');
    await expectOrderStatus(code('CNF'), 'CONFIRMED');

    detail = await openOrder(code('CAN'));
    await detail.getByLabel(/Mã giao dịch ngân hàng/).fill(`E2E-SECOND-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận thanh toán' }).click();
    await approveDialog('Xác nhận đã nhận tiền');
    await expectOrderStatus(code('CAN'), 'REFUND_REQUIRED');

    detail = await openOrder(code('CAN'));
    await detail.getByLabel(/Mã tham chiếu hoàn tiền/).fill(`E2E-SECOND-REF-${reconciliationRunId}`);
    await detail.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click();
    await approveDialog('Xác nhận đã hoàn tiền');
    await expectOrderStatus(code('CAN'), 'REFUNDED');

    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-vietqr-reconciliation.png'), fullPage: true });
  });
});
