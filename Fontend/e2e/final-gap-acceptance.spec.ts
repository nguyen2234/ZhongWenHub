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

test.describe('Final Gap Audit Live Browser E2E (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  test('1. Pre-flight DB guard confirms ZhongWenHub_Test (never Dev)', async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.isTestDatabase).toBe(true);
    expect(info.databaseName).not.toBe('ZhongWenHub_Dev');
  });

  test('2. Admin edits VIP plan & AI provider config and persists across reload', async ({ page }) => {
    await uiLogin(page, testCredentials.admin.email, testCredentials.admin.password());

    await page.goto(`${BASE_PATH}/management/admin/vip-plans`);
    await expect(page.getByText('Gói Basic', { exact: true })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Lưu gói Basic' }).click();
    await expect(page.getByText(/Đã lưu cấu hình gói/)).toBeVisible({ timeout: 8000 });

    await page.goto(`${BASE_PATH}/management/admin/ai-management`);
    await expect(page.getByText('Lưu cấu hình AI')).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Lưu cấu hình AI' }).click();
    await expect(page.getByText(/Đã lưu cấu hình AI provider/)).toBeVisible({ timeout: 8000 });

    await page.reload();
    await expect(page.getByText('Lưu cấu hình AI')).toBeVisible({ timeout: 15000 });
  });

  test('3. Teacher creates Teaching Package & persists across reload', async ({ page }) => {
    await uiLogin(page, testCredentials.teacher.email, testCredentials.teacher.password());

    const pkgTitle = `E2E Package ${Date.now()}`;
    await page.goto(`${BASE_PATH}/management/teacher/packages`);
    await expect(page.getByPlaceholder('Tên gói dạy học...')).toBeVisible({ timeout: 15000 });
    await page.getByPlaceholder('Tên gói dạy học...').fill(pkgTitle);
    await page.getByRole('button', { name: 'Tạo gói' }).click();
    await expect(page.getByText(pkgTitle)).toBeVisible({ timeout: 10000 });

    await page.reload();
    await expect(page.getByText(pkgTitle)).toBeVisible({ timeout: 15000 });
  });

  test('4. Content Manager loads dashboard & sees Support Report button', async ({ page }) => {
    await uiLogin(page, testCredentials.contentManager.email, testCredentials.contentManager.password());

    await page.goto(`${BASE_PATH}/management/content-manager/dashboard`);
    await expect(page.getByText('Báo cáo sự cố')).toBeVisible({ timeout: 15000 });
  });

  test('5. Student submits Support ticket & views VIP / Packages / Classes', async ({ page }) => {
    await uiLogin(page, testCredentials.student.email, testCredentials.student.password());

    const uniqueSubject = `E2E Support ${Date.now()}`;
    await page.goto(`${BASE_PATH}/support`);
    await expect(page.getByPlaceholder('Tiêu đề vấn đề...')).toBeVisible({ timeout: 15000 });
    await page.getByPlaceholder('Tiêu đề vấn đề...').fill(uniqueSubject);
    await page.getByPlaceholder('Mô tả chi tiết lỗi hoặc vấn đề bạn gặp phải...').fill('Kiểm thử luồng gửi báo cáo hỗ trợ E2E.');
    await page.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }).click();
    await expect(page.getByText(uniqueSubject)).toBeVisible({ timeout: 10000 });

    await page.reload();
    await expect(page.getByText(uniqueSubject)).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/subscription`);
    await expect(page.getByText('Gói học VIP & Quyền lợi')).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/packages`);
    await expect(page.getByText('Gói dạy học của Giảng viên')).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/classes`);
    await expect(page.getByRole('heading', { name: 'Lớp Học Của Tôi' })).toBeVisible({ timeout: 15000 });
  });
});
