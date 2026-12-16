import { expect, test } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

test('Admin can open role permissions from the navigation', async ({ page, request }) => {
  await verifyTestDatabaseOrThrow(request);
  await page.goto('/ZhongWenHub/login');
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(testCredentials.admin.email);
  await page.locator('input[type="password"]').fill(testCredentials.admin.password());
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const navigation = page.getByRole('navigation', { name: 'Chức năng quản trị' });
  await navigation.getByRole('link', { name: 'Vai trò & Phân quyền' }).click();
  await expect(page).toHaveURL(/\/management\/admin\/roles/);
  await expect(page.getByRole('heading', { name: 'Quản lý vai trò hệ thống' })).toBeVisible();
});
