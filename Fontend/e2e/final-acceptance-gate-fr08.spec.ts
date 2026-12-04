import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const EVIDENCE_DIR = path.resolve(process.cwd(), '../qa/evidence/fr08');

// Valid 1x1 transparent PNG bytes (no external fixture file)
const MINIMAL_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

test.describe('FR-08 Real Backend E2E (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  const adjustmentReason = `QA-FR08-WALLET-${Date.now()}`;
  const adjustmentAmount = 10000;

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

    // 1. Admin Users -> search student -> open Student User Detail
    await page.goto('/ZhongWenHub/management/admin/users');
    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 10000 });
    const searchInput = page.getByLabel('Tìm theo tên hoặc email');
    await expect(searchInput).toBeVisible();
    const searchResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/admin/users') && res.url().includes('student%40zhongwenhub.edu.vn')
    );
    await searchInput.fill('student@zhongwenhub.edu.vn');
    await searchResponsePromise;
    await expect(page.getByText('student@zhongwenhub.edu.vn').first()).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-users-1440.png'), fullPage: true });

    const studentRow = page.locator('tr', { hasText: 'student@zhongwenhub.edu.vn' }).first();
    await studentRow.locator('button[aria-label^="Xem "]').click();
    await page.waitForURL(/\/management\/admin\/users\/.+/);

    // 2. Admin Wallet Adjustment on User Detail
    const ledgerSection = page.locator('section.admin-wallet-ledger');
    await expect(ledgerSection).toBeVisible({ timeout: 10000 });

    const adjustBtn = ledgerSection.getByRole('button', { name: 'Điều chỉnh số dư' });
    await expect(adjustBtn).toBeVisible();
    await adjustBtn.click();

    const adjustDialog = page.getByRole('dialog', { name: /điều chỉnh số dư/i });
    await expect(adjustDialog).toBeVisible();
    await adjustDialog.getByRole('button', { name: 'Cộng số dư' }).click();
    await adjustDialog.getByLabel(/Số tiền/i).fill(String(adjustmentAmount));
    await adjustDialog.getByLabel(/Lý do điều chỉnh/i).fill(adjustmentReason);

    const adjustResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/wallet/adjust') && res.request().method() === 'POST'
    );
    await adjustDialog.getByRole('button', { name: 'Xác nhận điều chỉnh' }).click();
    const adjustResponse = await adjustResponsePromise;
    expect(adjustResponse.status()).toBe(200);
    await expect(adjustDialog).toBeHidden({ timeout: 10000 });

    // Verify new adjustment appears in Admin's ledger and detail modal works
    const adjustedRow = ledgerSection.locator('tr', { hasText: adjustmentReason }).first();
    await expect(adjustedRow).toBeVisible({ timeout: 10000 });
    await expect(adjustedRow).toContainText('+10.000');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-user-wallet-adjusted-1440.png'), fullPage: true });

    await adjustedRow.getByRole('button', { name: 'Chi tiết' }).click();
    const detailDialog = page.getByRole('dialog', { name: /điều chỉnh/i });
    await expect(detailDialog).toBeVisible();
    await expect(detailDialog).toContainText(adjustmentReason);
    await detailDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(detailDialog).toBeHidden();

    // 3. Admin Wallet -> Transactions, Audit API, Reconciliation
    await page.goto('/ZhongWenHub/management/admin/wallet');
    await expect(page.getByRole('heading', { name: /giao dịch ví/i })).toBeVisible();
    const adminWalletRow = page.locator('tr', { hasText: 'student@zhongwenhub.edu.vn' }).first();
    await expect(adminWalletRow).toBeVisible({ timeout: 10000 });
    await expect(adminWalletRow).toContainText('ADMIN_ADJUST');
    await adminWalletRow.getByRole('button', { name: 'Chi tiết' }).click();
    const adminTxDialog = page.getByRole('dialog').first();
    await expect(adminTxDialog).toBeVisible();
    await expect(adminTxDialog).toContainText(adjustmentReason);
    await adminTxDialog.getByRole('button', { name: /đóng/i }).first().click();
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

  test('Student E2E: Wallet Transactions, Avatar Upload, Chatbot Visibility, Anti-Duplicate Audio & Responsive', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    // Instrument speechSynthesis & Audio before navigation to observe real playback anti-duplication
    await page.addInitScript(() => {
      const stats = {
        speakCalls: 0,
        cancelCalls: 0,
        audioPlayCalls: 0,
        audioPauseCalls: 0,
        activeSpeech: 0,
      };
      (window as any).__audioStats = stats;

      if ('speechSynthesis' in window) {
        const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
        const origCancel = window.speechSynthesis.cancel.bind(window.speechSynthesis);
        window.speechSynthesis.speak = (utterance: SpeechSynthesisUtterance) => {
          stats.speakCalls += 1;
          stats.activeSpeech += 1;
          const origOnEnd = utterance.onend;
          utterance.onend = function (ev) {
            stats.activeSpeech = Math.max(0, stats.activeSpeech - 1);
            if (origOnEnd) origOnEnd.call(this, ev);
          };
          setTimeout(() => {
            try {
              utterance.onstart?.(new Event('start') as SpeechSynthesisEvent);
            } catch {}
          }, 10);
          return origSpeak(utterance);
        };
        window.speechSynthesis.cancel = () => {
          stats.cancelCalls += 1;
          stats.activeSpeech = 0;
          return origCancel();
        };
      }

      const origAudioPlay = HTMLMediaElement.prototype.play;
      const origAudioPause = HTMLMediaElement.prototype.pause;
      HTMLMediaElement.prototype.play = function () {
        stats.audioPlayCalls += 1;
        return origAudioPlay.apply(this);
      };
      HTMLMediaElement.prototype.pause = function () {
        stats.audioPauseCalls += 1;
        return origAudioPause.apply(this);
      };
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/ZhongWenHub/login');
    await page.getByLabel(/email/i).fill('student@zhongwenhub.edu.vn');
    await page.getByRole('textbox', { name: 'Mật khẩu' }).fill('StudentPassword123!');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await page.waitForURL(/dashboard|home/);
    await page.waitForTimeout(800);

    // 1. Chatbot visible on allowed Student route (/dashboard), opens & closes drawer
    const chatbotBtn = page.locator('button.ai-tutor-floating-btn');
    await expect(chatbotBtn).toBeVisible({ timeout: 10000 });
    await chatbotBtn.click();
    const chatbotDrawer = page.locator('.ai-tutor-drawer, [role="dialog"]').filter({ hasText: /Trợ giảng AI/i }).first();
    await expect(chatbotDrawer).toBeVisible();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-dashboard-chatbot-open-1440.png'), fullPage: true });
    const closeDrawerBtn = page.getByRole('button', { name: /đóng/i }).first();
    await closeDrawerBtn.click();
    await expect(chatbotDrawer).toBeHidden();

    // 2. Student Wallet -> view transactions including Admin's adjustment, filter & open detail
    await page.goto('/ZhongWenHub/wallet');
    await expect(page.getByRole('heading', { name: 'Ví của tôi' })).toBeVisible({ timeout: 10000 });
    const walletText = await page.locator('body').innerText();
    expect(walletText).not.toContain('NaN');
    expect(walletText).not.toContain('Invalid Date');
    await expect(page.getByRole('button', { name: /nạp tiền/i }).first()).toBeDisabled();

    // Chatbot must be hidden on /wallet
    await expect(chatbotBtn).toHaveCount(0);

    // Verify Admin's adjustment transaction is listed in Student's ledger
    const txRow = page.locator('button.wallet-transaction', { hasText: adjustmentReason }).first();
    await expect(txRow).toBeVisible({ timeout: 10000 });
    await expect(txRow).toContainText('+10.000');

    // Filter by ADMIN_ADJUST
    await page.getByLabel('Loại').selectOption('ADMIN_ADJUST');
    await expect(txRow).toBeVisible();

    // Click transaction to open detail modal and assert real values
    await txRow.click();
    const txDetailDialog = page.getByRole('dialog', { name: /điều chỉnh ví/i });
    await expect(txDetailDialog).toBeVisible({ timeout: 10000 });
    await expect(txDetailDialog).toContainText(adjustmentReason);
    await expect(txDetailDialog).toContainText('10.000');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-wallet-tx-detail-1440.png'), fullPage: true });
    await txDetailDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(txDetailDialog).toBeHidden();

    // 3. Student Profile -> Upload avatar & verify persistence + image load
    await page.goto('/ZhongWenHub/profile');
    await expect(page.getByRole('heading', { name: 'Hồ sơ cá nhân' })).toBeVisible({ timeout: 10000 });
    await expect(chatbotBtn).toHaveCount(0);

    const fileInput = page.locator('.profile-avatar-tools input[type="file"]');
    await fileInput.setInputFiles({
      name: 'qa-avatar.png',
      mimeType: 'image/png',
      buffer: MINIMAL_PNG_BUFFER,
    });

    const saveAvatarBtn = page.getByRole('button', { name: /lưu ảnh đại diện/i });
    await expect(saveAvatarBtn).toBeVisible();

    const uploadResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/auth/me/avatar') && res.request().method() === 'POST'
    );
    await saveAvatarBtn.click();
    const uploadResponse = await uploadResponsePromise;
    expect(uploadResponse.status()).toBe(200);
    await expect(saveAvatarBtn).toBeHidden({ timeout: 10000 });

    const avatarImg = page.locator('img.profile-avatar-image');
    await expect(avatarImg).toBeVisible();
    await expect(avatarImg).toHaveAttribute('src', /\/uploads\/avatars\//);

    // Reload and verify avatar persists and loads cleanly (naturalWidth > 0)
    await page.reload();
    await expect(avatarImg).toBeVisible({ timeout: 10000 });
    await expect(avatarImg).toHaveAttribute('src', /\/uploads\/avatars\//);
    const avatarLoaded = await avatarImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
    expect(avatarLoaded).toBe(true);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-profile-avatar-1440.png'), fullPage: true });

    // 4. Vocabulary page -> Chatbot visible again + Click "Nghe" anti-duplicate playback
    await page.goto('/ZhongWenHub/vocabulary');
    await expect(chatbotBtn).toBeVisible({ timeout: 10000 });

    const listenButtons = page.locator('button[aria-label^="Nghe phát âm"]');
    await expect(listenButtons.first()).toBeVisible({ timeout: 10000 });
    const count = await listenButtons.count();
    expect(count).toBeGreaterThanOrEqual(2);

    // Reset stats before testing rapid double-click on the SAME button
    await page.evaluate(() => {
      const s = (window as any).__audioStats;
      s.speakCalls = 0;
      s.cancelCalls = 0;
      s.audioPlayCalls = 0;
      s.audioPauseCalls = 0;
    });

    // Rapidly click the SAME Nghe button twice -> must NOT start duplicate playback
    await listenButtons.nth(0).click();
    await listenButtons.nth(0).click();
    await page.waitForTimeout(100);

    const sameBtnStats = await page.evaluate(() => (window as any).__audioStats);
    const sameBtnStarts = sameBtnStats.speakCalls + sameBtnStats.audioPlayCalls;
    expect(sameBtnStarts).toBe(1);

    // Click a DIFFERENT Nghe button -> must cancel/stop previous before starting new
    await listenButtons.nth(1).click();
    await page.waitForTimeout(100);

    const switchBtnStats = await page.evaluate(() => (window as any).__audioStats);
    const activeAudioCount = await page.evaluate(() => {
      const audios = Array.from(document.querySelectorAll('audio'));
      return audios.filter((a) => !a.paused).length;
    });
    expect(activeAudioCount).toBeLessThanOrEqual(1);
    expect(switchBtnStats.speakCalls + switchBtnStats.audioPlayCalls).toBe(2);
    expect(switchBtnStats.cancelCalls + switchBtnStats.audioPauseCalls).toBeGreaterThanOrEqual(1);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-vocabulary-audio-1440.png'), fullPage: true });

    // 5. Focus/Exam routes hide chatbot overlay
    await page.goto('/ZhongWenHub/mock-exams');
    await page.waitForTimeout(600);
    await expect(chatbotBtn).toHaveCount(0);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-mock-exams-no-chatbot-1440.png'), fullPage: true });

    for (const width of [768, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(300);
      const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(hasOverflow).toBe(false);
    }
    expect(errors).toEqual([]);
  });
});
