import { test, expect } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

if (process.env.PLAYWRIGHT_BROWSER_CHANNEL) {
  test.use({ channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL });
}

test('homework navigation stays on the selected page after login', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.student.email);
  await page.getByPlaceholder('Nhập mật khẩu').fill(testCredentials.student.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => !url.pathname.endsWith('/login'));

  const homework = page.getByRole('button', { name: 'Bài tập được giao' });
  const group = page.getByRole('button', { name: 'HỌC CÙNG GIÁO VIÊN' });
  await expect(group).toBeVisible();
  if (!await homework.isVisible()) {
    await group.click();
  }
  await homework.click();
  await expect(page).toHaveURL(/\/homework$/);
  // The former delayed login redirect ran 450 ms after authentication.
  await page.waitForTimeout(700);
  await expect(page).toHaveURL(/\/homework$/);
  await expect(page.getByRole('heading', { name: 'Bài tập', exact: true })).toBeVisible();
});
