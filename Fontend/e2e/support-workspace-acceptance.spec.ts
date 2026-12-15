import { test, expect, type Page, type Browser } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { testCredentials } from './config/test-credentials.config';
import { readFile } from 'node:fs/promises';

const APP = '/ZhongWenHub';

async function uiLogin(page: Page, email: string, password: string) {
  await page.goto(`${APP}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
}

test.describe('P08 support and operations (isolated Testing database)', () => {
  test('Admin escalates an attachment and the assigned Content Manager resolves it', async ({ browser, request }) => {
    await verifyTestDatabaseOrThrow(request);
    const subject = `P08 attachment ${Date.now()}`;
    const contexts = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
    try {
      const [student, admin, manager] = await Promise.all(contexts.map((context) => context.newPage()));
      await uiLogin(student, testCredentials.student.email, testCredentials.student.password());
      await student.goto(`${APP}/support`);
      await student.getByPlaceholder('Tiêu đề vấn đề...').fill(subject);
      await student.getByPlaceholder(/Mô tả chi tiết lỗi/i).fill('Synthetic content report.');
      await student.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }).click();
      await expect(student.getByText(subject, { exact: false }).first()).toBeVisible();

      await uiLogin(admin, testCredentials.admin.email, testCredentials.admin.password());
      await admin.goto(`${APP}/management/admin/support-requests`);
      await admin.getByPlaceholder('Tìm tên, email hoặc nội dung').fill(subject);
      await admin.getByText(subject, { exact: true }).first().click();
      await admin.locator('input[type=file]').setInputFiles({ name: 'support-check.txt', mimeType: 'text/plain', buffer: Buffer.from('Synthetic attachment') });
      await expect(admin.getByRole('button', { name: 'support-check.txt' })).toBeVisible();
      await admin.getByPlaceholder('Lý do chuyển cho Content Manager').fill('Synthetic content review');
      await admin.getByRole('button', { name: 'Chuyển cho Content Manager' }).click();
      await expect(admin.getByText('Đã chuyển cho Content Manager.')).toBeVisible();

      await uiLogin(manager, testCredentials.contentManager.email, testCredentials.contentManager.password());
      await manager.goto(`${APP}/management/content-manager/issues`);
      await manager.getByRole('row').filter({ hasText: subject }).getByRole('button', { name: 'Xử lý', exact: true }).click();
      await manager.getByRole('button', { name: 'Nhận xử lý báo cáo này' }).click();
      const downloadButton = manager.getByRole('button', { name: 'Tải support-check.txt' });
      await expect(downloadButton).toBeEnabled();
      const downloadPromise = manager.waitForEvent('download');
      await downloadButton.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe('support-check.txt');
      expect(await readFile(await download.path(), 'utf8')).toBe('Synthetic attachment');
      await manager.getByRole('button', { name: 'Xử lý xong & Phản hồi Support' }).click();
      await manager.locator('textarea').nth(0).fill('Synthetic review completed');
      await manager.locator('textarea').nth(1).fill('Synthetic feedback');
      const resolved = manager.waitForResponse((response) => response.url().includes('/resolve') && response.request().method() === 'POST');
      await manager.getByRole('button', { name: 'Hoàn tất & Phản hồi cho Support' }).click();
      expect((await resolved).ok()).toBe(true);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });

  test('preflight refuses non-disposable databases', async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.isTestDatabase).toBe(true);
    expect(info.databaseName).not.toBe('ZhongWenHub_Dev');
  });

  test('Student reports through UI; Admin closes; Student sees the persisted status', async ({ browser, request }) => {
    const db = await verifyTestDatabaseOrThrow(request);
    expect(db.isTestDatabase).toBe(true);
    const subject = `P08 isolated support ${Date.now()}`;
    const studentContext = await browser.newContext();
    const adminContext = await browser.newContext();
    try {
      const student = await studentContext.newPage();
      await uiLogin(student, testCredentials.student.email, testCredentials.student.password());
      await student.goto(`${APP}/support`);
      await expect(student.getByRole('heading', { name: /Báo cáo sự cố & Hỗ trợ học viên/i })).toBeVisible();
      await student.getByPlaceholder('Tiêu đề vấn đề...').fill(subject);
      await student.getByPlaceholder(/Mô tả chi tiết lỗi/i).fill('Luồng hỗ trợ P08 trên database dùng một lần.');
      await student.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }).click();
      await expect(student.getByText(/Đã gửi yêu cầu hỗ trợ/i)).toBeVisible({ timeout: 10000 });
      await expect(student.getByText(new RegExp(subject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeVisible({ timeout: 10000 });

      // Verify the real server-created notification and persist its read state via the UI.
      await student.goto(`${APP}/notifications`);
      await expect(student.getByRole('heading', { name: 'Thông báo' })).toBeVisible();
      const notification = student.locator('.notification-row').filter({ hasText: subject });
      await expect(notification).toBeVisible({ timeout: 10000 });
      await expect(notification.getByRole('heading', { name: 'Đã tiếp nhận yêu cầu hỗ trợ' })).toBeVisible();
      await notification.getByRole('button', { name: 'Đánh dấu đã đọc: Đã tiếp nhận yêu cầu hỗ trợ' }).click();
      await expect(notification.getByText('Chưa đọc')).toHaveCount(0);

      const admin = await adminContext.newPage();
      await uiLogin(admin, testCredentials.admin.email, testCredentials.admin.password());
      await admin.goto(`${APP}/management/admin/support-requests`);
      await expect(admin.locator('h1', { hasText: 'Hộp thư hỗ trợ' })).toBeVisible();
      const search = admin.getByRole('textbox', { name: 'Tìm yêu cầu' });
      await search.fill(subject);
      const item = admin.getByRole('button').filter({ hasText: subject }).first();
      await expect(item).toBeVisible({ timeout: 10000 });
      await item.click();
      await expect(admin.getByRole('heading', { name: subject })).toBeVisible();
      await admin.getByRole('button', { name: /Đóng yêu cầu/i }).click();
      await expect(admin.getByText('Yêu cầu đã được đóng.')).toBeVisible();

      await student.goto(`${APP}/support`);
      await expect(student.getByText(/CLOSED/).first()).toBeVisible({ timeout: 10000 });
      await expect(admin.getByRole('button', { name: /Gửi phản hồi/i })).toHaveCount(0);
    } finally {
      await Promise.all([studentContext.close(), adminContext.close()]);
    }
  });

  test('Student cannot enter Admin support operations', async ({ browser }) => {
    for (const credential of [testCredentials.student]) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        await uiLogin(page, credential.email, credential.password());
        await page.goto(`${APP}/management/admin/support-requests`);
        await expect(page).not.toHaveURL(/\/management\/admin\/support-requests$/);
        await expect(page.locator('h1', { hasText: 'Hộp thư hỗ trợ' })).toHaveCount(0);
      } finally {
        await context.close();
      }
    }
  });

  test('Teacher creates and reads a support ticket; cannot enter Admin operations', async ({ browser, request }) => {
    const db = await verifyTestDatabaseOrThrow(request);
    expect(db.isTestDatabase).toBe(true);
    const subject = `P08 teacher support ${Date.now()}`;
    const context = await browser.newContext();
    const otherTeacherContext = await browser.newContext();
    try {
      const teacher = await context.newPage();
      await uiLogin(teacher, testCredentials.teacher.email, testCredentials.teacher.password());
      await teacher.goto(`${APP}/management/teacher/support`, { waitUntil: 'domcontentloaded' });
      await expect(teacher.getByRole('heading', { name: 'Trung tâm hỗ trợ' })).toBeVisible();
      await teacher.getByRole('button', { name: 'Tạo yêu cầu' }).click();
      await teacher.getByPlaceholder('Tóm tắt vấn đề').fill(subject);
      await teacher.getByPlaceholder(/Mô tả các bước/i).fill('Ticket QA được tạo trong workspace hỗ trợ Teacher trên DB dùng một lần.');
      await teacher.getByRole('button', { name: 'Gửi yêu cầu' }).click();
      await expect(teacher.getByRole('button').filter({ hasText: subject })).toBeVisible();
      await expect(teacher.getByRole('heading', { name: subject })).toBeVisible();
      await teacher.goto(`${APP}/management/teacher/dashboard`, { waitUntil: 'domcontentloaded' });
      await teacher.getByRole('button', { name: 'Thông báo' }).click();
      const ticketNotification = teacher.getByRole('button').filter({ hasText: subject }).first();
      await expect(ticketNotification).toBeVisible({ timeout: 10000 });
      await ticketNotification.click();
      await expect(teacher).toHaveURL(/\/management\/teacher\/support$/);

      const otherTeacher = await otherTeacherContext.newPage();
      await uiLogin(otherTeacher, testCredentials.teacherB.email, testCredentials.teacherB.password());
      await otherTeacher.goto(`${APP}/management/teacher/support`, { waitUntil: 'domcontentloaded' });
      await expect(otherTeacher.getByRole('heading', { name: 'Trung tâm hỗ trợ' })).toBeVisible();
      await expect(otherTeacher.getByText(subject)).toHaveCount(0);

      await teacher.goto(`${APP}/management/admin/support-requests`, { waitUntil: 'domcontentloaded' });
      await expect(teacher).not.toHaveURL(/\/management\/admin\/support-requests$/);
      await expect(teacher.locator('h1', { hasText: 'Hộp thư hỗ trợ' })).toHaveCount(0);
    } finally {
      await Promise.all([context.close(), otherTeacherContext.close()]);
    }
  });
});
