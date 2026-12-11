import { test, expect, type Page } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const EVIDENCE_DIR = path.resolve(process.cwd(), '../qa/evidence/fr08');

// Valid 1x1 transparent PNG bytes (no external fixture file)
const MINIMAL_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

function parseVndAmount(text: string): number {
  const digits = text.replace(/[^\d-]/g, '');
  const parsed = Number.parseInt(digits, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Unable to parse VND amount from "${text}"`);
  }
  return parsed;
}

function formatVndDigits(amount: number): string {
  return Math.abs(amount).toLocaleString('vi-VN');
}

async function assertResponsiveAtViewports(page: Page, widths: number[] = [1440, 768, 390]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth, `Horizontal overflow at ${width}px`).toBeLessThanOrEqual(overflow.innerWidth + 2);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function assertChatbotHidden(page: Page) {
  await expect(page.locator('button.ai-tutor-floating-btn')).toHaveCount(0);
  const drawerCount = await page.locator('.ai-tutor-drawer').count();
  if (drawerCount > 0) {
    await expect(page.locator('.ai-tutor-drawer').first()).toBeHidden();
  }
}

test.describe('FR-08 Real Backend E2E (ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });

  const adjustmentReason = `QA-FR08-WALLET-${Date.now()}`;
  const adjustmentAmount = 10000;
  let sharedBeforeBalance = 0;
  let sharedAfterBalance = 0;

  test.beforeAll(() => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  });

  test('Admin E2E: User Detail, Wallet Adjustment (Before/After), Ledger, Audit API, Reconciliation & Responsive', async ({ page }) => {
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

    // 2. Admin Wallet Adjustment on User Detail with exact Before/After balance assertions
    const ledgerSection = page.locator('section.admin-wallet-ledger');
    await expect(ledgerSection).toBeVisible({ timeout: 10000 });

    const currentBalanceEl = ledgerSection.locator('.admin-wallet-metrics strong').first();
    sharedBeforeBalance = parseVndAmount(await currentBalanceEl.innerText());
    sharedAfterBalance = sharedBeforeBalance + adjustmentAmount;

    const adjustBtn = ledgerSection.getByRole('button', { name: 'Điều chỉnh số dư' });
    await expect(adjustBtn).toBeVisible();
    await adjustBtn.click();

    const adjustDialog = page.getByRole('dialog', { name: /điều chỉnh số dư/i });
    await expect(adjustDialog).toBeVisible();
    await adjustDialog.getByRole('button', { name: 'Cộng số dư' }).click();
    await adjustDialog.getByLabel(/Số tiền/i).fill(String(adjustmentAmount));
    await adjustDialog.getByLabel(/Lý do điều chỉnh/i).fill(adjustmentReason);
    await expect(adjustDialog).toContainText(formatVndDigits(sharedAfterBalance));

    const adjustResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/wallet/adjust') && res.request().method() === 'POST'
    );
    await adjustDialog.getByRole('button', { name: 'Xác nhận điều chỉnh' }).click();
    const adjustResponse = await adjustResponsePromise;
    expect(adjustResponse.status()).toBe(200);
    await expect(adjustDialog).toBeHidden({ timeout: 10000 });

    await expect.poll(async () => parseVndAmount(await currentBalanceEl.innerText())).toBe(sharedAfterBalance);

    // Verify new adjustment appears in Admin's ledger with exact before/after balance
    const adjustedRow = ledgerSection.locator('tr', { hasText: adjustmentReason }).first();
    await expect(adjustedRow).toBeVisible({ timeout: 10000 });
    await expect(adjustedRow).toContainText(`+${formatVndDigits(adjustmentAmount)}`);
    await expect(adjustedRow).toContainText(formatVndDigits(sharedAfterBalance));
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-user-wallet-adjusted-1440.png'), fullPage: true });

    await adjustedRow.getByRole('button', { name: 'Chi tiết' }).click();
    const detailDialog = page.getByRole('dialog', { name: /điều chỉnh/i });
    await expect(detailDialog).toBeVisible();
    await expect(detailDialog).toContainText(adjustmentReason);
    await expect(detailDialog).toContainText(formatVndDigits(sharedBeforeBalance));
    await expect(detailDialog).toContainText(formatVndDigits(sharedAfterBalance));
    await detailDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(detailDialog).toBeHidden();

    // Responsive check on Admin User Detail (1440, 768, 390)
    await assertResponsiveAtViewports(page, [1440, 768, 390]);

    // 3. Admin Wallet -> Transactions, Audit API (matching reason + before/after), Reconciliation (0 discrepancy)
    await page.goto('/ZhongWenHub/management/admin/wallet');
    await expect(page.getByRole('heading', { name: /giao dịch ví/i })).toBeVisible();
    const adminWalletRow = page.locator('tr', { hasText: 'student@zhongwenhub.edu.vn' }).first();
    await expect(adminWalletRow).toBeVisible({ timeout: 10000 });
    await expect(adminWalletRow).toContainText('ADMIN_ADJUST');
    await expect(adminWalletRow).toContainText(formatVndDigits(sharedAfterBalance));
    await adminWalletRow.getByRole('button', { name: 'Chi tiết' }).click();
    const adminTxDialog = page.getByRole('dialog').first();
    await expect(adminTxDialog).toBeVisible();
    await expect(adminTxDialog).toContainText(adjustmentReason);
    await expect(adminTxDialog).toContainText(formatVndDigits(sharedBeforeBalance));
    await expect(adminTxDialog).toContainText(formatVndDigits(sharedAfterBalance));
    await adminTxDialog.getByRole('button', { name: /đóng/i }).first().click();
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-transactions-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Audit API' }).click();
    const auditRow = page.locator('tr', { hasText: adjustmentReason }).first();
    await expect(auditRow).toBeVisible({ timeout: 10000 });
    await expect(auditRow).toContainText('student@zhongwenhub.edu.vn');
    await expect(auditRow).toContainText(formatVndDigits(sharedBeforeBalance));
    await expect(auditRow).toContainText(formatVndDigits(sharedAfterBalance));
    const auditText = await page.locator('body').innerText();
    expect(auditText).not.toContain('NaN');
    expect(auditText).not.toContain('Invalid Date');
    expect(auditText).not.toContain('AuthAuditRecord đầy đủ');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-audit-1440.png'), fullPage: true });

    await page.getByRole('button', { name: 'Đối chiếu số dư' }).click();
    const reconRow = page.locator('tr', { hasText: 'student@zhongwenhub.edu.vn' }).first();
    await expect(reconRow).toBeVisible({ timeout: 10000 });
    await expect(reconRow).toContainText(formatVndDigits(sharedAfterBalance));
    await expect(reconRow).toContainText('0 ₫');
    await expect(reconRow).toContainText('Khớp');
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'admin-wallet-reconciliation-1440.png'), fullPage: true });

    // Responsive check on Admin Wallet (1440, 768, 390)
    await assertResponsiveAtViewports(page, [1440, 768, 390]);
    expect(errors).toEqual([]);
  });

  test('Student E2E: Wallet Transactions, Avatar Upload, Chatbot Show/Hide (incl. Runners), Audio & Responsive', async ({ page }) => {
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
    await page.getByRole('button', { name: /đóng/i }).first().click();
    await expect(chatbotDrawer).toBeHidden();

    // 2. Student Wallet -> balance matches Admin adjustment, ledger & detail modal, chatbot hidden, responsive
    await page.goto('/ZhongWenHub/wallet');
    await expect(page.getByRole('heading', { name: 'Ví của tôi' })).toBeVisible({ timeout: 10000 });
    const walletText = await page.locator('body').innerText();
    expect(walletText).not.toContain('NaN');
    expect(walletText).not.toContain('Invalid Date');
    await expect(page.getByRole('button', { name: /nạp tiền/i }).first()).toBeDisabled();
    await expect(page.locator('.wallet-balance-panel strong')).toContainText(formatVndDigits(sharedAfterBalance));
    await assertChatbotHidden(page);

    const txRow = page.locator('button.wallet-transaction', { hasText: adjustmentReason }).first();
    await expect(txRow).toBeVisible({ timeout: 10000 });
    await expect(txRow).toContainText(`+${formatVndDigits(adjustmentAmount)}`);

    await page.getByLabel('Loại').selectOption('ADMIN_ADJUST');
    await expect(txRow).toBeVisible();

    await txRow.click();
    const txDetailDialog = page.getByRole('dialog', { name: /điều chỉnh ví/i });
    await expect(txDetailDialog).toBeVisible({ timeout: 10000 });
    await expect(txDetailDialog).toContainText(adjustmentReason);
    await expect(txDetailDialog).toContainText(formatVndDigits(sharedBeforeBalance));
    await expect(txDetailDialog).toContainText(formatVndDigits(sharedAfterBalance));
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-wallet-tx-detail-1440.png'), fullPage: true });
    await txDetailDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(txDetailDialog).toBeHidden();
    await assertResponsiveAtViewports(page, [1440, 768, 390]);

    // 3. Student Profile -> Upload avatar & verify persistence + image load + chatbot hidden + responsive
    await page.goto('/ZhongWenHub/profile');
    await expect(page.getByRole('heading', { name: 'Hồ sơ cá nhân' })).toBeVisible({ timeout: 10000 });
    await assertChatbotHidden(page);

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

    await page.reload();
    await expect(avatarImg).toBeVisible({ timeout: 10000 });
    await expect(avatarImg).toHaveAttribute('src', /\/uploads\/avatars\//);
    const avatarLoaded = await avatarImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
    expect(avatarLoaded).toBe(true);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-profile-avatar-1440.png'), fullPage: true });
    await assertResponsiveAtViewports(page, [1440, 768, 390]);

    // 4. Vocabulary page -> Chatbot visible again + Click "Nghe" anti-duplicate playback
    await page.goto('/ZhongWenHub/vocabulary');
    await expect(chatbotBtn).toBeVisible({ timeout: 10000 });

    const listenButtons = page.locator('button[aria-label^="Nghe phát âm"]');
    await expect(listenButtons.first()).toBeVisible({ timeout: 10000 });
    expect(await listenButtons.count()).toBeGreaterThanOrEqual(2);

    await page.evaluate(() => {
      const s = (window as any).__audioStats;
      s.speakCalls = 0;
      s.cancelCalls = 0;
      s.audioPlayCalls = 0;
      s.audioPauseCalls = 0;
    });

    await listenButtons.nth(0).click();
    await listenButtons.nth(0).click();
    await page.waitForTimeout(100);

    const sameBtnStats = await page.evaluate(() => (window as any).__audioStats);
    expect(sameBtnStats.speakCalls + sameBtnStats.audioPlayCalls).toBe(1);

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

    // 5. Focus Lesson with real data -> Chatbot & overlay completely hidden + Responsive
    const lessonsRes = await page.request.get('/api/v1/content/lessons?courseId=11111111-1111-1111-1111-111111111111&status=PUBLISHED');
    expect(lessonsRes.ok()).toBe(true);
    const lessonsPayload = await lessonsRes.json();
    const publishedLessonId = lessonsPayload?.items?.[0]?.id;
    expect(publishedLessonId).toBeTruthy();
    await page.goto(`/ZhongWenHub/lesson/${publishedLessonId}/focus`);
    await expect(page.locator('.focus-lesson-header, .lesson-studio-header, h1, h2').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('body')).not.toContainText('Không thể tải bài học');
    await expect(page.locator('body')).not.toContainText('Chọn một bài học từ giáo trình để bắt đầu');
    await assertChatbotHidden(page);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-focus-lesson-no-chatbot-1440.png'), fullPage: true });
    await assertResponsiveAtViewports(page, [1440, 768, 390]);

    // 6. Homework Runner with real data -> Chatbot & overlay completely hidden + Responsive
    await page.goto('/ZhongWenHub/homework');
    const hwLink = page.locator('a[href*="/homework/"]').first();
    await expect(hwLink).toBeVisible({ timeout: 10000 });
    await hwLink.click();
    await page.waitForURL(/\/homework\/[^/]+$/);
    const startHwBtn = page.getByRole('button', { name: /bắt đầu làm bài|tiếp tục làm bài|làm lượt tiếp theo/i });
    await expect(startHwBtn).toBeVisible({ timeout: 10000 });
    await startHwBtn.click();
    await page.waitForURL(/\/homework\/[^/]+\/run/);
    await expect(page.locator('main, .runner-shell, .homework-runner').first()).toBeVisible({ timeout: 10000 });
    await assertChatbotHidden(page);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-homework-runner-no-chatbot-1440.png'), fullPage: true });
    await assertResponsiveAtViewports(page, [1440, 768, 390]);

    // 7. Exam Runner with real data -> Chatbot & overlay completely hidden + Responsive
    await page.goto('/ZhongWenHub/mock-exams');
    await assertChatbotHidden(page);
    const examCard = page.getByRole('button', { name: 'Xem cấu trúc' }).first();
    await expect(examCard).toBeVisible({ timeout: 10000 });
    await examCard.click();
    const startExamBtn = page.getByRole('button', { name: /bắt đầu lượt thi|tiếp tục làm bài/i }).first();
    await expect(startExamBtn).toBeVisible({ timeout: 10000 });
    await startExamBtn.click();
    await expect(page.getByRole('button', { name: 'Tạm rời phòng thi' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('timer')).toBeVisible({ timeout: 10000 });
    await assertChatbotHidden(page);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, 'student-exam-runner-no-chatbot-1440.png'), fullPage: true });
    await assertResponsiveAtViewports(page, [1440, 768, 390]);

    expect(errors).toEqual([]);
  });
});
