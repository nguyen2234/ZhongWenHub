import { test, expect, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

const BASE = '/ZhongWenHub';
const password = testCredentials.teacher.password();

async function login(page: Page, email: string) {
  await page.goto(`${BASE}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 15000 });
}

test.describe('P04 classes, schedule and attendance (real ZhongWenHub_Test)', () => {
  test.describe.configure({ mode: 'serial' });
  test('P04 preflight database guard', async ({ request }) => {
    const db = await verifyTestDatabaseOrThrow(request);
    expect(db.isTestDatabase).toBe(true);
  });

  test('P04-01 create and edit class through teacher UI', async ({ page }) => {
    await login(page, testCredentials.teacher.email);
    await page.goto(`${BASE}/management/teacher/classes`);
    await expect(page.locator('.teacher-classes-page')).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Tạo Lớp Mới/i }).first().click();
    const name = `P04 QA ${Date.now()}`;
    const createDialog = page.getByRole('dialog', { name: /Tạo Lớp Học Mới/i });
    await createDialog.getByRole('textbox').first().fill(name);
    await page.locator('input[placeholder="CLS-HSK3-024"]').fill(`P04-${Date.now().toString().slice(-8)}`);
    // Official dated sessions require a bounded course period. Set it through
    // the same date controls a teacher uses; leaving the optional end date blank
    // correctly makes the confirmation endpoint reject the request with 400.
    const dateInputs = page.locator('input[type="date"]');
    await expect(dateInputs).toHaveCount(2);
    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 35);
    const toDateInput = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    await dateInputs.nth(0).fill(toDateInput(startDate));
    await dateInputs.nth(1).fill(toDateInput(endDate));
    await page.getByRole('button', { name: /Thêm buổi học/i }).click();
    await page.getByRole('button', { name: /Tạo lớp học/i }).click();
    await page.getByPlaceholder(/Tìm theo tên hoặc mã lớp/i).fill(name);
    await expect(page.getByRole('link', { name }).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('link', { name }).first().click();
    await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 15000 });
    const createdClassId = page.url().match(/\/classes\/([^/?#]+)/)?.[1];
    expect(createdClassId, 'capture actual browser-created ClassId').toBeTruthy();
    await page.getByRole('button', { name: /Chỉnh sửa/i }).click();
    const description = page.locator('textarea').first();
    if (await description.count()) await description.fill('P04 QA edited');
    await page.getByRole('button', { name: /Cập nhật/i }).click();
    await page.reload();
    await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('tab', { name: /Học viên|Students/i }).click();
    await page.getByRole('button', { name: /Thêm Học Viên/i }).click();
    const studentEmail = testCredentials.student.email;
    await page.getByPlaceholder(/student@zhongwenhub/i).fill(studentEmail);
    await page.getByRole('button', { name: /Xác nhận ghi danh/i }).click();
    await expect(page.getByRole('table').getByText(studentEmail).first()).toBeVisible({ timeout: 15000 });
    const enrollmentRows = page.getByRole('table').locator('tbody tr');
    const enrollmentCount = await enrollmentRows.count();
    await page.getByRole('button', { name: /Thêm Học Viên/i }).click();
    await page.getByPlaceholder(/student@zhongwenhub/i).fill(studentEmail);
    await page.getByRole('button', { name: /Xác nhận ghi danh/i }).click();
    await expect(enrollmentRows).toHaveCount(enrollmentCount);
    await page.getByRole('button', { name: /Hủy bỏ/i }).click();

    // Continue the same browser-created class through official schedule confirmation.
    await page.getByRole('tab', { name: /Lịch Dạy/i }).click();
    const confirmSchedule = page.getByRole('button', { name: /Xác nhận lịch chính thức/i });
    await expect(confirmSchedule).toBeVisible();
    const confirmation = page.waitForResponse((response) => response.url().includes(`/teacher/classes/${createdClassId}/schedules/confirm`) && response.request().method() === 'POST');
    await confirmSchedule.click();
    const confirmResponse = await confirmation;
    const confirmBody = await confirmResponse.text();
    expect(confirmResponse.ok(), `schedule confirmation failed for ClassId ${createdClassId}: ${confirmResponse.status()} ${confirmBody}`).toBe(true);
    const generatedSessions = JSON.parse(confirmBody) as Array<{ id: string }>;
    expect(generatedSessions.length, 'official schedule should return generated session IDs').toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByText(/Thời Khóa Biểu|Lịch Dạy/i).first()).toBeVisible();
  });

  test('P04-02 class detail tabs render schedule and attendance UI', async ({ page }) => {
    await login(page, testCredentials.teacher.email);
    await page.goto(`${BASE}/management/teacher/classes`);
    const first = page.locator('a[href*="/management/teacher/classes/"]').first();
    await expect(first).toBeVisible({ timeout: 15000 });
    await first.click();
    await expect(page.locator('.teacher-classes-page')).toBeVisible();
    await page.getByRole('tab', { name: /Lịch Dạy/i }).click();
    await expect(page.getByText(/Lịch Dạy/)).toBeVisible();
    await page.getByRole('tab', { name: /Điểm danh/i }).click();
    await expect(page.getByText(/Điểm danh lớp/i)).toBeVisible();
  });

  test('P04-03 student and teacher role authorization remains enforced', async ({ page }) => {
    await login(page, testCredentials.student.email);
    const token = await page.evaluate(() => localStorage.getItem('zhongwenhub_access_token') || '');
    const response = await page.request.get('http://127.0.0.1:5000/api/v1/teacher/classes', { headers: { Authorization: `Bearer ${token}` } });
    expect([401, 403]).toContain(response.status());
  });
});
