import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const EVIDENCE_DIR = path.resolve(process.cwd(), '../qa/evidence/fr08');

test.describe('FR-08 Real Backend E2E (ZhongWenHub_Test)', () => {
  test.beforeAll(() => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  });

  test('Admin Wallet, Audit API, Reconciliation & Responsive', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    await page.goto('/ZhongWenHub/management/admin/wallet');
    await expect(page.getByRole('heading', { name: /giao dịch ví/i })).toBeVisible();

    // Audit API tab
    await page.getByRole('button', { name: 'Audit API' }).click();
    await page.waitForTimeout(800);
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Invalid Date');
    expect(bodyText).not.toContain('AuthAuditRecord đầy đủ');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-audit-1440.png'), fullPage: true });

    // Reconciliation tab
    await page.getByRole('button', { name: 'Đối chiếu số dư' }).click();
    await page.waitForTimeout(800);

    // Responsive 768px & 390px
    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow).toBe(false);
    }
    expect(errors).toEqual([]);
  });

  test('Student Dashboard, Wallet Summary, Profile & Responsive', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('student@zhongwenhub.edu.vn');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('StudentPassword123!');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/dashboard|home/);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-dashboard-1440.png'), fullPage: true });

    // Wallet
    await page.goto('/ZhongWenHub/wallet');
    await page.waitForTimeout(1000);
    const walletText = await page.locator('body').innerText();
    expect(walletText).not.toContain('NaN');
    expect(walletText).not.toContain('Invalid Date');
    await expect(page.getByRole('button', { name: /nạp tiền/i }).first()).toBeDisabled();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-wallet-1440.png'), fullPage: true });

    // Profile
    await page.goto('/ZhongWenHub/profile');
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-profile-1440.png'), fullPage: true });

    // Responsive 768px & 390px
    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow).toBe(false);
    }
    expect(errors).toEqual([]);
  });
});
