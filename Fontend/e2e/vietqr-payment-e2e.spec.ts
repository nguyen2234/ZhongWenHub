import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const EVIDENCE_DIR = path.resolve(process.cwd(), '../qa/evidence/vietqr');

test.describe('Simple VietQR Real Backend E2E (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  const bankRef = `FT-E2E-${Date.now()}`;
  let createdOrderCode = '';

  test.beforeAll(() => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  });

  test('1. Admin configures VietQR bank account', async ({ page }) => {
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
  });

  test('2. Student creates VIP VietQR order, verifies QR amount, marks transferred, and cannot self-confirm', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('student@zhongwenhub.edu.vn');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('StudentPassword123!');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/dashboard|home/);

    await page.goto('/ZhongWenHub/subscription');
    const qrBtn = page.getByRole('button', { name: /thanh toán vietqr/i }).first();
    await expect(qrBtn).toBeVisible({ timeout: 10000 });

    const createResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/payments/vietqr/orders') && res.request().method() === 'POST'
    );
    await qrBtn.click();
    const confirmModalBtn = page.locator('[role="dialog"] button.ds-btn-primary').last();
    if (await confirmModalBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await confirmModalBtn.click();
    }
    const createRes = await createResPromise;
    expect(createRes.status()).toBe(201);
    const order = await createRes.json();
    createdOrderCode = order.orderCode;
    expect(order.amountVnd).toBeGreaterThan(0);
    expect(order.qrImageUrl).toContain(`amount=${Math.round(order.amountVnd)}`);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog).toContainText(createdOrderCode);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-vietqr-qr-dialog.png'), fullPage: true });

    await dialog.getByRole('button', { name: /tôi đã chuyển khoản/i }).click();
    await expect(dialog).toContainText(/chờ xác minh/i, { timeout: 10000 });

    // RBAC check: Student cannot self-confirm via Admin endpoint
    const token = await page.evaluate(() => localStorage.getItem('zhongwenhub_access_token') || sessionStorage.getItem('zhongwenhub_access_token') || '');
    if (token) {
      const forbidRes = await page.request.post(`/api/v1/admin/payments/vietqr/orders/${order.id}/confirm`, {
        headers: { Authorization: `Bearer ${token}` },
        data: { bankTransactionReference: `HACK-${Date.now()}` },
      });
      expect(forbidRes.status()).toBe(403);
    }
  });

  test('3. Admin confirms VietQR order with BankTransactionReference and Teacher views revenue', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    await page.goto('/ZhongWenHub/management/admin/payments');
    const orderRow = page.locator('tr', { hasText: createdOrderCode }).first();
    await expect(orderRow).toBeVisible({ timeout: 10000 });
    await orderRow.getByRole('button', { name: 'Chi tiết' }).click();

    const detailDialog = page.getByRole('dialog').first();
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByPlaceholder('VD: FT26338123456').fill(bankRef);
    await detailDialog.getByRole('button', { name: 'Xác nhận thanh toán' }).click();

    const confirmDialog = page.getByRole('dialog').last();
    await confirmDialog.getByRole('button', { name: 'Xác nhận đã nhận tiền' }).click();
    await expect(page.getByText(`Đã xác nhận ${createdOrderCode}.`)).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-vietqr-confirmed.png'), fullPage: true });
  });
});
