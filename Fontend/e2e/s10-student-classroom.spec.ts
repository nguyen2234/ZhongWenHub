import { expect, test, type Page, type Route } from '@playwright/test';

const currentClass = {
  id: 'class-1', name: 'HSK 2 giao tiếp buổi tối', code: 'CLS-HSK2-01', hskLevelId: 'level-hsk-2',
  teacherName: 'Cô Lý', status: 'ACTIVE', startDate: '2026-11-01T00:00:00Z', locationType: 'ONLINE',
  schedulesSummary: 'T3 (19:00–20:30)', enrolledAt: '2026-10-20T10:00:00Z',
};
const completedClass = { ...currentClass, id: 'class-2', name: 'HSK 1 nhập môn', code: 'CLS-HSK1-04', hskLevelId: 'level-hsk-1', teacherName: 'Thầy Trần', status: 'COMPLETED' };
const sessions = [
  { id: 'session-1', classId: 'class-1', className: currentClass.name, classCode: currentClass.code, hskLevelId: currentClass.hskLevelId, sessionDate: '2026-12-06', dayOfWeek: 'SUNDAY', startTime: '19:00', endTime: '20:30', timezone: 'Asia/Ho_Chi_Minh', status: 'SCHEDULED', locationType: 'ONLINE', meetingUrl: 'https://meet.example.test/class-1', roomLocation: null, topic: 'Mua sắm', notes: null, lessonPlanId: 'plan-1', lessonPlanTitle: 'Bài 5: 你要买什么', cancelledReason: null },
  { id: 'session-cancelled', classId: 'class-1', className: currentClass.name, classCode: currentClass.code, hskLevelId: currentClass.hskLevelId, sessionDate: '2026-12-03', dayOfWeek: 'THURSDAY', startTime: '19:00', endTime: '20:30', timezone: 'Asia/Ho_Chi_Minh', status: 'CANCELLED', locationType: 'ONLINE', meetingUrl: null, roomLocation: null, topic: 'Buổi bổ sung', notes: null, lessonPlanId: null, lessonPlanTitle: null, cancelledReason: 'Giáo viên bận lịch', },
];
const homework = [{ assignmentId: 'assignment-1', title: 'Ôn tập HSK 2 · Bài 5', description: 'Bài tập của lớp', classId: 'class-1', className: currentClass.name, classCode: currentClass.code, hskLevelId: 'level-hsk-2', status: 'PUBLISHED', dueDate: '2026-12-12', maxAttempts: 2, attemptsUsed: 0, isOverdue: false, isClosed: false, canStartAttempt: true, totalPoints: 100 }];

async function fixtureApi(page: Page, options: { empty?: boolean; inaccessible?: boolean; failList?: boolean; failCalendar?: boolean } = {}) {
  const calls: string[] = [];
  let calendarFailuresRemaining = options.failCalendar ? 1 : 0;
  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    calls.push(`${route.request().method()} ${path}${url.search}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: 'student-fixture', email: 'student@example.test', displayName: 'Học viên', roles: ['STUDENT'], currentHskLevel: 2 } });
    if (path.endsWith('/teacher/my-enrolled-classes/class-1')) return options.inaccessible ? json({ detail: 'Bạn chưa được ghi danh.' }, 404) : json(currentClass);
    if (path.endsWith('/teacher/my-enrolled-classes')) return options.failList ? json({ detail: 'Tạm thời không khả dụng.' }, 503) : json(options.empty ? [] : [currentClass, completedClass]);
    if (path.endsWith('/student/calendar')) {
      if (calendarFailuresRemaining > 0) { calendarFailuresRemaining--; return json({ detail: 'Lịch tạm thời không khả dụng.' }, 503); }
      return json(sessions);
    }
    if (path.endsWith('/student/homework')) return json(homework);
    return json({});
  });
  return calls;
}

test('class list separates lifecycle states, searches current enrollment and opens owned-class detail', async ({ page }) => {
  const calls = await fixtureApi(page);
  await page.goto('/ZhongWenHub/classes');
  await expect(page.getByRole('heading', { name: 'Lớp học của tôi' })).toBeVisible();
  expect(await page.getByRole('main').count()).toBe(1);
  await expect(page.getByRole('link', { name: /HSK 2 giao tiếp buổi tối/ })).toBeVisible();
  await expect(page.getByText('HSK 1 nhập môn')).toHaveCount(0);
  await expect(page.locator('.classroom-card-list').getByRole('heading', { name: currentClass.name })).toBeVisible();
  await page.getByRole('tab', { name: /Đã kết thúc/ }).click();
  await expect(page.getByText('HSK 1 nhập môn')).toBeVisible();
  await expect(page.locator('.classroom-card-list').getByText(currentClass.name)).toHaveCount(0);
  await page.getByRole('tab', { name: /Còn hiệu lực/ }).click();
  await page.getByLabel('Tìm lớp học').fill('Cô Lý');
  await expect(page.getByRole('link', { name: /HSK 2 giao tiếp buổi tối/ })).toBeVisible();
  await expect(page.getByText('HSK 1 nhập môn')).toHaveCount(0);
  expect(calls.some((call) => call.includes('/teacher/my-enrolled-classes'))).toBe(true);
  await page.getByRole('link', { name: /HSK 2 giao tiếp buổi tối/ }).click();
  await expect(page).toHaveURL(/\/classes\/class-1$/);
  await expect(page.locator('.classroom-detail-heading').getByRole('heading', { name: currentClass.name })).toBeVisible();
  expect(await page.getByRole('main').count()).toBe(1);
  await expect(page.getByText('Cô Lý')).toBeVisible();
  await expect(page.getByText('Đang ghi danh')).toBeVisible();
  await expect(page.getByText('Đã hủy')).toBeVisible();
  await expect(page.getByText('Giáo viên bận lịch')).toBeVisible();
  await expect(page.getByRole('link', { name: /Vào phòng học/ })).toHaveAttribute('href', 'https://meet.example.test/class-1');
  await expect(page.getByRole('link', { name: /Ôn tập HSK 2/ })).toHaveAttribute('href', '/ZhongWenHub/homework/assignment-1');
  await expect(page.getByText('Điểm danh cá nhân')).toHaveCount(0);
  expect(calls.some((call) => call.includes('/teacher/my-enrolled-classes/class-1'))).toBe(true);
  expect(calls.some((call) => call.includes('/student/calendar?from='))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `/tmp/s10-classroom-${test.info().project.name}.png`, fullPage: true });
});

test('calendar HTTP errors stay visible with retry on class list and class detail', async ({ page }) => {
  await fixtureApi(page, { failCalendar: true });
  await page.goto('/ZhongWenHub/classes');
  await expect(page.getByRole('alert').getByText(/Lịch buổi học chưa tải được/)).toBeVisible();
  await page.getByRole('button', { name: 'Thử lại lịch' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('BUỔI HỌC SẮP TỚI')).toBeVisible();

  await fixtureApi(page, { failCalendar: true });
  await page.goto('/ZhongWenHub/classes/class-1');
  await expect(page.getByRole('alert').getByText(/Lịch buổi học chưa tải được/)).toBeVisible();
  await page.getByRole('button', { name: 'Thử lại lịch' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Mua sắm')).toBeVisible();
});

test('classroom distinguishes empty, service error, and no longer enrolled states', async ({ page }) => {
  await fixtureApi(page, { empty: true });
  await page.goto('/ZhongWenHub/classes');
  await expect(page.getByRole('heading', { name: 'Chưa có lớp đang ghi danh' })).toBeVisible();

  await fixtureApi(page, { failList: true });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Không tải được lớp học' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();

  await fixtureApi(page, { inaccessible: true });
  await page.goto('/ZhongWenHub/classes/class-1');
  await expect(page.getByRole('heading', { name: 'Không thể truy cập lớp này' })).toBeVisible();
});
