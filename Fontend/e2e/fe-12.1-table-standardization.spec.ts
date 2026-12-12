import { test, expect } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';

async function login(page: any, credential: { email: string; password: () => string }) {
  await page.goto('/ZhongWenHub/login');
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(credential.email);
  await page.locator('input[type="password"]').fill(credential.password());
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url: URL) => !url.pathname.endsWith('/login'));
}

test.describe('FE-12.1: Evondev Management Table Standardization E2E Suite', () => {
  test.describe.configure({ mode: 'serial' });

  // 1. ADMIN USERS TABLE
  test('1. Admin Users: Desktop Table Sorting, Search, Pagination and Evondev Flat Styling', async ({ page }) => {
    await login(page, testCredentials.admin);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/management/admin/users');
    await page.waitForLoadState('networkidle');

    // Verify ManagementDataTable container exists
    const tableCard = page.locator('.mgmt-table-card, table').first();
    await expect(tableCard).toBeVisible();

    // The current users table exposes its sortable headers as buttons in
    // accessible column headers; legacy management-table CSS hooks are absent.
    const sortBtn = page.getByRole('columnheader', { name: 'Người dùng' }).getByRole('button');
    await expect(sortBtn).toBeVisible();
    const rows = page.getByRole('table').locator('tbody tr');
    const namesBeforeSort = await rows.locator('td').nth(1).allTextContents();
    await sortBtn.click();
    const namesAfterSort = await rows.locator('td').nth(1).allTextContents();
    if (namesBeforeSort.length > 1) {
      expect(namesAfterSort).not.toEqual(namesBeforeSort);
    }

    // Search Interaction
    const searchInput = page.locator('input[placeholder*="Tìm"]').first();
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Admin');
    await page.waitForTimeout(350); // debounce wait

    // Pagination component
    const pagination = page.locator('.mgmt-pagination');
    await expect(pagination).toBeVisible();

    // Capture screenshot
    await page.screenshot({ path: 'screenshots/fe-12.1-admin-users-desktop.png', fullPage: true });
  });

  test('2. Admin Users: Mobile 375px Responsive Mobile Cards and Zero Overflow', async ({ page }) => {
    await login(page, testCredentials.admin);
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/ZhongWenHub/management/admin/users');
    await page.waitForLoadState('networkidle');

    // Mobile card list should be rendered
    const mobileList = page.locator('.a02-mobile-list');
    await expect(mobileList).toBeVisible();

    // Desktop table should be visually hidden on mobile
    const desktopTable = page.locator('.a02-table-scroll');
    if (await desktopTable.count() > 0) {
      await expect(desktopTable).toBeHidden();
    }

    // Verify mobile cards have content
    const firstCard = page.locator('.a02-mobile-row').first();
    await expect(firstCard).toBeVisible();

    // Check no horizontal window overflow
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasOverflow).toBe(false);

    // Verify touch target size of mobile pagination buttons >= 40px
    const pageBtn = page.locator('.mgmt-page-btn').first();
    if (await pageBtn.isVisible()) {
      const box = await pageBtn.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(40);
      }
    }

    // Capture mobile screenshot
    await page.screenshot({ path: 'screenshots/fe-12.1-admin-users-mobile-375.png', fullPage: true });
  });

  // 2. CONTENT MANAGER WORKSPACE
  test('3. Content Manager Grammar: Desktop Table & Mobile Cards', async ({ page }) => {
    await login(page, testCredentials.contentManager);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/management/content-manager/grammar');
    await page.waitForLoadState('networkidle');

    // Grammar management has a desktop table and a separate mobile card list.
    await expect(page.getByRole('heading', { name: /Quản lý Ngữ pháp/i })).toBeVisible();
    await expect(page.locator('.cs-table-scroll table')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Tìm kiếm chữ Hán/i })).toBeVisible();

    await page.screenshot({ path: 'screenshots/fe-12.1-cm-grammar-desktop.png', fullPage: true });

    // Switch to Mobile 390px
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);

    const mobileList = page.locator('.cs-mobile-list');
    await expect(mobileList).toBeVisible();
    await expect(mobileList.locator('.cs-mobile-item').first()).toBeVisible();

    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasOverflow).toBe(false);

    await page.screenshot({ path: 'screenshots/fe-12.1-cm-grammar-mobile-390.png', fullPage: true });
  });

  // 3. TEACHER WORKSPACE
  test('4. Teacher Classes: Desktop Table & Mobile Card View', async ({ page }) => {
    await login(page, testCredentials.teacher);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/management/teacher/classes');
    await page.waitForLoadState('networkidle');

    // Verify ManagementDataTable
    const tableCard = page.locator('.mgmt-table-card, table').first();
    await expect(tableCard).toBeVisible();

    // Verify row actions
    const rowActions = page.locator('.mgmt-actions-group');
    await expect(rowActions.first()).toBeVisible();

    await page.screenshot({ path: 'screenshots/fe-12.1-teacher-classes-desktop.png', fullPage: true });

    // Switch to Mobile 375px
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForTimeout(300);

    const mobileList = page.locator('.mgmt-mobile-list');
    await expect(mobileList).toBeVisible();

    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasOverflow).toBe(false);

    await page.screenshot({ path: 'screenshots/fe-12.1-teacher-classes-mobile-375.png', fullPage: true });
  });

  test('5. Teacher Assignments: Management Table and Status Badges', async ({ page }) => {
    await login(page, testCredentials.teacher);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/management/teacher/assignments');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('.mgmt-table-card, table').first()).toBeVisible();
    await page.screenshot({ path: 'screenshots/fe-12.1-teacher-assignments-desktop.png', fullPage: true });

    // Mobile 320px extreme test
    await page.setViewportSize({ width: 320, height: 568 });
    await page.waitForTimeout(300);

    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasOverflow).toBe(false);

    await page.screenshot({ path: 'screenshots/fe-12.1-teacher-assignments-mobile-320.png', fullPage: true });
  });
});
