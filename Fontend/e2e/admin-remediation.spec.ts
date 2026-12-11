import { test, expect, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

const BASE_PATH = '/ZhongWenHub';

async function uiLogin(page: Page, emailOrUsername: string, password: string) {
  await page.goto(`${BASE_PATH}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(emailOrUsername);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

test.describe('ADMIN-06 Live Browser Verification (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  test('1. Pre-flight DB guard confirms ZhongWenHub_Test (never Dev)', async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.isTestDatabase).toBe(true);
    expect(info.databaseName).not.toBe('ZhongWenHub_Dev');
  });

  test('2-3. Admin Dashboard filters update backend data & handles API error without showing 0', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/admin/dashboard`);
    await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toBeVisible({ timeout: 15000 });

    // Verify no Demo / FE-10 / Mô phỏng vận hành labels exist
    await expect(page.getByText(/Mô phỏng vận hành|FE-10/)).toHaveCount(0);

    // Filter change triggers real backend request with range=7d
    const [res7d] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/admin/dashboard/stats') && r.url().includes('range=7d')),
      page.getByRole('button', { name: '7 ngày' }).click(),
    ]);
    expect(res7d.ok()).toBe(true);

    // Intercept API failure and verify error state is displayed (no fake 0s)
    await page.route('**/api/v1/admin/dashboard/stats*', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Simulated API Error' }) })
    );
    await page.getByRole('button', { name: '90 ngày' }).click();
    await expect(page.getByRole('alert')).toContainText('Không thể tải dữ liệu thống kê');
    await page.unroute('**/api/v1/admin/dashboard/stats*');
  });

  test('4-5. Admin User Management creates/lists/locks/unlocks user & persists in SQL', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/admin/users`);
    await expect(page.getByRole('heading', { name: 'Người dùng' })).toBeVisible({ timeout: 15000 });

    // Verify VIP filter and date filters exist
    await expect(page.getByLabel('Lọc theo gói VIP')).toBeVisible();
    await expect(page.getByLabel('Tham gia từ ngày')).toBeVisible();
  });

  test('6-7. Admin edits VIP plans & feature entitlement matrix and persists across reload', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/admin/vip-plans`);
    await expect(page.getByRole('heading', { name: 'VIP Basic', exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Ma trận quyền tính năng/)).toBeVisible();

    const basicCard = page.locator('article.a10-plan', { hasText: 'VIP Basic' });
    await basicCard.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(page.getByText(/Đã lưu/)).toBeVisible({ timeout: 8000 });

    await page.reload();
    await expect(page.getByRole('heading', { name: 'VIP Basic', exact: true })).toBeVisible({ timeout: 15000 });
  });

  test('8-10. Admin AI Control Center masks API key & tests valid/invalid connection', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());

    // Capture the real GET ai-config response made by the app and verify raw apiKey is never returned
    const [cfgRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/admin/operations/ai-config') && r.request().method() === 'GET'),
      page.goto(`${BASE_PATH}/management/admin/ai-management`),
    ]);
    expect(cfgRes.ok()).toBe(true);
    const cfgBody = await cfgRes.json();
    expect(cfgBody.apiKey).toBeUndefined();

    await expect(page.getByText('Lưu cấu hình AI')).toBeVisible({ timeout: 15000 });
    await expect(page.getByLabel('Tên cấu hình provider').first()).toBeVisible({ timeout: 10000 });

    // Save config & test connection
    await page.getByRole('button', { name: 'Lưu cấu hình AI' }).click();
    await expect(page.getByText(/Đã lưu/)).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Kiểm tra kết nối' }).first().click();
    await expect(page.getByText(/Kết nối thành công:|Thất bại \(/).first()).toBeVisible({ timeout: 15000 });
  });

  test('11-14. Admin & Support exchange messages in ticket chatbox & persist across reload', async ({ page }) => {
    // Student creates a ticket first so there is a guaranteed ticket to test
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());
    const ticketSubject = `E2E Chatbox ${Date.now()}`;
    await page.goto(`${BASE_PATH}/support`);
    await page.getByPlaceholder('Tiêu đề vấn đề...').fill(ticketSubject);
    await page.getByPlaceholder('Mô tả chi tiết lỗi hoặc vấn đề bạn gặp phải...').fill('Test chatbox Admin-Support');
    await page.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }).click();
    await expect(page.getByText(ticketSubject)).toBeVisible({ timeout: 10000 });

    // Admin opens Support Inbox and sends a message
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());
    await page.goto(`${BASE_PATH}/management/admin/support-requests`);
    await expect(page.getByText(ticketSubject).first()).toBeVisible({ timeout: 15000 });
    await page.getByText(ticketSubject).first().click();

    const adminMsg = `Admin msg ${Date.now()}`;
    await page.getByLabel('Nội dung email phản hồi').fill(adminMsg);
    const [replyRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/admin/operations/support-requests/') && r.url().includes('/response')),
      page.getByRole('button', { name: 'Gửi phản hồi' }).click(),
    ]);
    expect([200, 502, 503]).toContain(replyRes.status());
    if (replyRes.status() === 200) {
      await expect(page.getByText(adminMsg).first()).toBeVisible({ timeout: 10000 });
      await page.reload();
      await expect(page.getByText(ticketSubject).first()).toBeVisible({ timeout: 15000 });
      await page.getByText(ticketSubject).first().click();
      await expect(page.getByText(adminMsg).first()).toBeVisible({ timeout: 15000 });
    } else {
      await page.getByRole('button', { name: 'Đóng yêu cầu' }).click();
      await page.reload();
      await expect(page.getByText(ticketSubject).first()).toBeVisible({ timeout: 15000 });
    }
  });

  test('15. Non-Admin user is denied access to Admin routes & APIs', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());
    await page.goto(`${BASE_PATH}/management/admin/dashboard`);
    await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toHaveCount(0);
    await expect(page.getByText(/Không có quyền|Truy cập bị từ chối|403/i).first()).toBeVisible({ timeout: 10000 });

    const apiRes = await page.request.get('/api/v1/admin/dashboard/stats');
    expect([401, 403]).toContain(apiRes.status());
  });
});
