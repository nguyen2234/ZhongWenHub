import { expect, test, type Page, type Route } from '@playwright/test';

const packageRecord = {
  id: 'package-1', teacherId: 'teacher-1', teacherName: 'Linh Nguyễn', title: 'Tiếng Trung giao tiếp HSK 2',
  description: 'Luyện giao tiếp theo các tình huống thường ngày.', hskLevelId: 'level-hsk-2', courseId: 'course-2',
  courseTitle: 'Giáo trình HSK 2', status: 'PUBLISHED', version: 3, feeVnd: 1200000, totalSessions: 12,
  scheduleSummary: 'Thứ 3, 5 · 19:00', linkedClassId: 'class-2', linkedClassName: 'Lớp HSK 2 buổi tối',
  assignmentTemplates: [{ title: 'Ôn tập bài 1–3', description: 'Củng cố từ vựng và mẫu câu.', durationMinutes: 30, passScore: 70, questionIds: ['q1'] }],
  createdAt: '2026-11-01T10:00:00Z',
};

const pendingRequest = {
  id: 'enrollment-1', packageId: 'package-1', packageTitle: packageRecord.title, feeVnd: 1200000,
  totalSessions: 12, scheduleSummary: packageRecord.scheduleSummary, teacherId: 'teacher-1', teacherName: 'Linh Nguyễn',
  studentId: 'student-1', studentName: 'Học viên', studentEmail: 'student@example.test', status: 'PENDING',
  studentNote: 'Buổi tối phù hợp', teacherNote: null, reviewedAt: null, createdAt: '2026-12-01T10:00:00Z',
};

async function installPackageFixtures(page: Page, options: { initialEnrollments?: unknown[]; enrollmentStatus?: number } = {}) {
  const calls: string[] = [];
  await page.route('**/api/v1/**', async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: 'student-1', email: 'student@example.test', displayName: 'Học viên', roles: ['STUDENT'] } });
    if (path.endsWith('/teaching-packages/my-enrollments')) return json(options.initialEnrollments ?? [], options.enrollmentStatus ?? 200);
    if (request.method() === 'POST' && path.endsWith('/teaching-packages/package-1/enroll')) return json({ ...pendingRequest, studentNote: JSON.parse(request.postData() || '{}').note });
    if (path.endsWith('/teaching-packages/package-1')) return json(packageRecord);
    if (path.endsWith('/teaching-packages')) return json([packageRecord, { ...packageRecord, id: 'package-2', title: 'Nền tảng HSK 1', teacherName: 'Minh Trần', hskLevelId: 'level-hsk-1', courseTitle: null }]);
    return json({});
  });
  return calls;
}

test('student can search, filter and inspect actual published package data', async ({ page }) => {
  const calls = await installPackageFixtures(page);
  await page.goto('/ZhongWenHub/packages');
  await expect(page.getByRole('heading', { name: 'Gói học tập', exact: true })).toBeVisible();
  await expect(page.getByText('Giáo trình HSK 2')).toBeVisible();
  await expect(page.getByText(/1\.200\.000/).first()).toBeVisible();
  await page.getByRole('textbox', { name: 'Tìm tên gói, giáo viên hoặc giáo trình' }).fill('Minh Trần');
  await expect(page.getByRole('heading', { name: 'Nền tảng HSK 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tiếng Trung giao tiếp HSK 2' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Xóa lọc' }).click();
  await page.getByRole('button', { name: 'Xem chương trình' }).first().click();
  await expect(page.getByRole('dialog', { name: 'Tiếng Trung giao tiếp HSK 2' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nội dung chương trình' })).toBeVisible();
  await expect(page.getByText('Gửi yêu cầu không thu học phí ngay.')).toBeVisible();
  expect(calls).toContain('GET /api/v1/teaching-packages');
  expect(calls).toContain('GET /api/v1/teaching-packages/package-1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s13-packages-detail-${test.info().project.name}.png`, fullPage: true });
});

test('enrollment is pending until teacher review and preserves the backend response', async ({ page }) => {
  const calls = await installPackageFixtures(page);
  await page.goto('/ZhongWenHub/packages');
  await page.getByRole('button', { name: 'Xem chương trình' }).first().click();
  await page.getByLabel('Lời nhắn cho giảng viên').fill('Buổi tối phù hợp');
  await page.getByRole('button', { name: 'Gửi yêu cầu đăng ký' }).click();
  await expect(page.getByRole('dialog').getByText('Đang chờ giảng viên phản hồi')).toBeVisible();
  expect(calls).toContain('POST /api/v1/teaching-packages/package-1/enroll');
  await page.getByRole('button', { name: 'Đóng chi tiết gói học' }).click();
  await page.getByRole('tab', { name: /Yêu cầu của tôi/ }).click();
  await expect(page.getByRole('heading', { name: 'Tiếng Trung giao tiếp HSK 2' })).toBeVisible();
  await expect(page.getByText('Buổi tối phù hợp')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('existing active request prevents a duplicate; enrollment lookup failure is not treated as empty', async ({ page }) => {
  await installPackageFixtures(page, { initialEnrollments: [pendingRequest] });
  await page.goto('/ZhongWenHub/packages');
  await expect(page.getByText('Đang chờ giảng viên phản hồi').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tìm hiểu & đăng ký' })).toHaveCount(1);

  await page.route('**/api/v1/teaching-packages/my-enrollments', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Temporarily unavailable' }) }));
  await page.reload();
  await expect(page.getByText('Chưa kiểm tra được yêu cầu hiện có')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Không thể kiểm tra' }).first()).toBeDisabled();
});
