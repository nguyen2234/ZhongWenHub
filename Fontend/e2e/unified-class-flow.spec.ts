import { test, expect, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

const BASE = '/ZhongWenHub';

async function login(page: Page, credential: { email: string; password: () => string }) {
  await page.goto(`${BASE}/login`);
  await page.getByPlaceholder('Email hoặc tên đăng nhập').fill(credential.email);
  await page.locator('input[type="password"]').fill(credential.password());
  const response = page.waitForResponse(r => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  expect((await response).ok()).toBe(true);
}

test('Teacher, reviewer and student share one class flow', async ({ browser, request }) => {
  test.setTimeout(90_000);
  await verifyTestDatabaseOrThrow(request);
  const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext()));
  try {
    const [teacher, reviewer, student] = await Promise.all(contexts.map(c => c.newPage()));
    const title = `QA lớp thống nhất ${Date.now()}`;
    await login(teacher, testCredentials.teacher);
    await teacher.goto(`${BASE}/management/teacher/packages`);
    await expect(teacher).toHaveURL(/\/management\/teacher\/classes$/);
    await teacher.getByRole('button', { name: 'Tạo lớp', exact: true }).click();
    await teacher.getByLabel('Tên lớp', { exact: true }).fill(title);
    await teacher.getByLabel('Cấp độ HSK').selectOption('level-hsk-1');
    await teacher.getByLabel('Học phí (VND)').fill('0');
    await teacher.getByLabel('Số buổi').fill('2');
    await teacher.getByLabel('Sức chứa').fill('5');
    await teacher.getByLabel('Ngày bắt đầu').fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    await teacher.getByLabel('Ngày kết thúc').fill(new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10));
    await teacher.getByRole('button', { name: 'Tạo bản nháp' }).click();
    const card = teacher.getByRole('article').filter({ hasText: title });
    await card.getByRole('button', { name: 'Gửi duyệt' }).click();
    await expect(card.getByText('Lớp đang chờ Content Manager duyệt.')).toBeVisible();

    await login(reviewer, testCredentials.contentManager);
    await reviewer.goto(`${BASE}/management/content-manager/courses`);
    const row = reviewer.getByRole('row').filter({ hasText: title });
    await row.getByRole('button', { name: 'Phê duyệt' }).click();
    await expect(row.getByText('Đang mở ghi danh')).toBeVisible();

    await login(student, testCredentials.student);
    await student.goto(`${BASE}/packages`);
    await expect(student).toHaveURL(/\/classes$/);
    const studentCard = student.getByRole('article').filter({ hasText: title });
    await studentCard.getByRole('button', { name: 'Tìm hiểu & đăng ký' }).click();
    const dialog = student.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Ghi danh miễn phí' }).click();
    const open = dialog.getByRole('link', { name: 'Mở lớp học' });
    await expect(open).toBeVisible();
    const classPath = (await open.getAttribute('href')) ?? '';
    expect(classPath).toMatch(/^\/ZhongWenHub\/classes\/[0-9a-f-]{36}$/i);
    await dialog.getByRole('button', { name: 'Đóng chi tiết lớp học' }).click();
    await student.getByRole('tab', { name: 'Của tôi' }).click();
    await expect(student.getByText(title, { exact: true }).first()).toBeVisible();

    await teacher.reload();
    const manage = card.getByRole('link', { name: 'Quản lý lớp' });
    await expect(manage).toHaveAttribute('href', `${BASE}/management/teacher${classPath.slice(BASE.length)}`);
    await manage.click();
    await expect(teacher.getByText(title, { exact: true }).first()).toBeVisible();
    await teacher.getByRole('tab', { name: /Lịch Dạy/i }).click();
    await teacher.getByRole('button', { name: 'Thiết lập lịch tuần' }).click();
    await teacher.getByRole('button', { name: 'Thêm buổi' }).click();
    await teacher.getByRole('button', { name: 'Lưu lịch tuần' }).click();
    await teacher.getByRole('button', { name: 'Xác nhận lịch chính thức' }).click();
    await expect(teacher.getByText('Đã xác nhận lịch')).toBeVisible();
    await student.goto(classPath);
    await expect(student.getByText(title, { exact: true }).first()).toBeVisible();
  } finally {
    await Promise.all(contexts.map(c => c.close()));
  }
});
