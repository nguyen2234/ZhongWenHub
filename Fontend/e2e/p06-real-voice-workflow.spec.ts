import { expect, test, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';

async function login(page: Page, role: 'admin' | 'student') {
  const credentials = testCredentials[role];
  await page.goto('/ZhongWenHub/login');
  await page.fill('#login-email', credentials.email);
  await page.fill('#login-password', credentials.password());
  await Promise.all([
    page.waitForResponse((response) => response.url().includes('/auth/login') && response.status() === 200),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
}

test.describe('P06 real voice workflow', () => {
  test.setTimeout(240_000);

  test.beforeAll(async ({ request }) => {
    await verifyTestDatabaseOrThrow(request);
  });

  test('admin verifies protected Gemini configuration and student completes three fixture voice turns', async ({ browser }) => {
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await login(admin, 'admin');
    await admin.goto('/ZhongWenHub/management/admin/ai-management');
    await expect(admin.getByRole('heading', { name: /Cấu hình Trợ lý AI/ })).toBeVisible();
    await expect(admin.getByTestId('ai-connection-status')).toContainText(/Kết nối thành công|Đã kết nối|CONNECTED/i);
    await expect(admin.getByLabel('Provider AI mặc định')).toHaveValue('Gemini');
    await expect(admin.getByLabel('Chọn Model AI')).toHaveValue('gemini-3-flash-preview');
    await expect(admin.getByLabel('API Key AI mặc định')).toHaveAttribute('placeholder', /Để trống để giữ key hiện tại/);
    await adminContext.close();

    const studentContext = await browser.newContext({ permissions: ['microphone'] });
    const student = await studentContext.newPage();
    await student.addInitScript(() => {
      const devices = navigator.mediaDevices;
      if (!devices) return;
      Object.defineProperty(devices, 'getUserMedia', {
        configurable: true,
        value: async () => {
          const fixture = new Audio('/ZhongWenHub/audio/hsk4/les1_dialogue.mp3');
          fixture.loop = true;
          fixture.volume = 1;
          await fixture.play();
          if (typeof fixture.captureStream !== 'function') throw new Error('Audio fixture capture is not supported.');
          return fixture.captureStream();
        },
      });
    });
    await login(student, 'student');
    await student.goto('/ZhongWenHub/ai-live');
    await expect(student.getByRole('heading', { name: /Phòng Luyện Giao Tiếp AI/ })).toBeVisible();
    await student.getByRole('button', { name: 'Bắt đầu phiên' }).click();
    await expect(student.getByText('Đang hội thoại')).toBeVisible();

    let sessionId = '';
    for (let turn = 1; turn <= 3; turn++) {
      await student.getByRole('button', { name: 'Nói bằng micro' }).click();
      await expect(student.getByRole('button', { name: 'Dừng ghi âm' })).toBeVisible();
      await student.waitForTimeout(1800);
      const audioResponsePromise = student.waitForResponse((response) =>
        response.url().includes('/messages/audio') && response.request().method() === 'POST',
        { timeout: 90_000 },
      );
      await student.getByRole('button', { name: 'Dừng ghi âm' }).click();
      const audioResponse = await audioResponsePromise;
      expect(audioResponse.status(), `Voice turn ${turn} HTTP response`).toBe(200);
      const payload = await audioResponse.json() as {
        id: string;
        status: string;
        messages: Array<{ role: string; contentZh: string; correction?: { hasError?: boolean } }>;
        responseAudioDataUrl?: string;
      };
      sessionId = payload.id;
      expect(payload.status).toBe('ACTIVE');
      expect(payload.messages.filter((message) => message.role === 'user').length).toBeGreaterThanOrEqual(turn);
      expect(payload.messages.filter((message) => message.role === 'assistant').length).toBeGreaterThanOrEqual(turn + 1);
      expect(payload.messages.filter((message) => message.role === 'user').at(-1)?.contentZh.trim()).not.toBe('');
      expect(payload.messages.filter((message) => message.role === 'assistant').at(-1)?.contentZh.trim()).not.toBe('');
      expect(payload.responseAudioDataUrl).toMatch(/^data:audio\/wav;base64,/);
      await expect(student.getByRole('button', { name: 'Dừng phát âm thanh' })).toBeVisible({ timeout: 10_000 });
      await student.getByRole('button', { name: 'Dừng phát âm thanh' }).click();
    }

    expect(sessionId).not.toBe('');
    await student.getByRole('button', { name: 'Kết thúc' }).click();
    await expect(student.getByText('Đã kết thúc')).toBeVisible();
    await student.reload();
    await expect(student.getByText(/Lịch sử phiên luyện tập \([1-9]/)).toBeVisible();
    await expect(student.getByRole('button', { name: /HSK 1 · Đã xong/ }).first()).toBeVisible();
    console.log(`[P06] Completed real voice session ${sessionId} with three Mandarin audio fixture turns.`);
    await studentContext.close();
  });

  test('microphone permission denial keeps text fallback available without uploading audio', async ({ browser }) => {
    const context = await browser.newContext();
    const student = await context.newPage();
    await login(student, 'student');
    await student.goto('/ZhongWenHub/ai-live');
    await expect(student.getByRole('heading', { name: /Phòng Luyện Giao Tiếp AI/ })).toBeVisible();
    await student.getByRole('button', { name: 'Bắt đầu phiên' }).click();
    await expect(student.getByText('Đang hội thoại')).toBeVisible();

    const audioUploads: string[] = [];
    student.on('request', (request) => {
      if (request.url().includes('/messages/audio')) audioUploads.push(request.url());
    });
    await student.getByRole('button', { name: 'Nói bằng micro' }).click();
    await expect(student.getByText(/Không thể truy cập microphone/)).toBeVisible({ timeout: 10_000 });
    await expect(student.getByPlaceholder(/Nhập câu tiếng Trung/)).toBeEnabled();
    expect(audioUploads).toHaveLength(0);
    await context.close();
  });
});
