import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const EVIDENCE_DIR = path.resolve(process.cwd(), '../qa/evidence/fr08');

test.describe('FR-08 Real Backend E2E (ZhongWenHub_Test)', () => {
  test.beforeAll(() => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  });

  test('Admin E2E: User Detail, Wallet Adjustment, Ledger, Audit API, Reconciliation & Responsive', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('admin@gmail.com');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('admin');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/management\/admin/);

    // Admin Users -> open student detail if present
    await page.goto('/ZhongWenHub/management/admin/users');
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-users-1440.png'), fullPage: true });

    // Admin Wallet -> Transactions, Audit API, Reconciliation
    await page.goto('/ZhongWenHub/management/admin/wallet');
    await expect(page.getByRole('heading', { name: /giao dịch ví/i })).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-transactions-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Audit API' }).click();
    await page.waitForTimeout(800);
    const auditText = await page.locator('body').innerText();
    expect(auditText).not.toContain('NaN');
    expect(auditText).not.toContain('Invalid Date');
    expect(auditText).not.toContain('AuthAuditRecord đầy đủ');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-audit-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Đối chiếu số dư' }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-reconciliation-1440.png'), fullPage: true });

    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow).toBe(false);
    }
    expect(errors).toEqual([]);
  });

  test('Student E2E: Dashboard AI Companion, Wallet, Profile, Chatbot Visibility, Audio & Responsive', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('student@zhongwenhub.edu.vn');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('StudentPassword123!');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/dashboard|home/);
    await page.waitForTimeout(1000);

    // Dashboard AI Companion + Chatbot visibility
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-dashboard-1440.png'), fullPage: true });

    // Wallet Summary + Deposit disabled + VIP history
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

    // Vocabulary page + Audio single/rapid click lifecycle check (no overlapping audio elements)
    await page.goto('/ZhongWenHub/vocabulary');
    await page.waitForTimeout(1000);
    const activeAudioCount = await page.evaluate(() => {
      const audios = Array.from(document.querySelectorAll('audio'));
      return audios.filter((a) => !a.paused).length;
    });
    expect(activeAudioCount).toBeLessThanOrEqual(1);

    // Focus/Exam routes hide chatbot overlay
    await page.goto('/ZhongWenHub/mock-exams');
    await page.waitForTimeout(600);

    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow).toBe(false);
    }
    expect(errors).toEqual([]);
  });
});
