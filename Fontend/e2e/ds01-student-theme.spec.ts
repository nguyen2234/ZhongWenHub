import { expect, test, type Page, type Route } from '@playwright/test';

async function installPackageFixtures(page: Page) {
  const calls: string[] = [];
  const packageId = '00000000-0000-0000-0000-000000000101';
  const secondPackageId = '00000000-0000-0000-0000-000000000102';
  await page.route('**/api/v1/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    calls.push(`${route.request().method()} ${path}`);
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path.endsWith('/auth/refresh')) return json({ accessToken: 'fixture-token', expiresIn: 900, user: { id: '00000000-0000-0000-0000-000000000601', email: 'student@example.test', displayName: 'Học viên', roles: ['STUDENT'] } });
    if (path.endsWith('/teaching-packages/my-enrollments')) return json([]);
    if (path.endsWith('/teaching-packages')) return json([
      { id: packageId, teacherId: '00000000-0000-0000-0000-000000000301', teacherName: 'Linh Nguyễn', title: 'Tiếng Trung giao tiếp HSK 2', description: 'Luyện giao tiếp theo các tình huống thường ngày.', hskLevelId: 'level-hsk-2', courseId: '00000000-0000-0000-0000-000000000501', courseTitle: 'Giáo trình HSK 2', status: 'PUBLISHED', version: 3, feeVnd: 1200000, totalSessions: 12, scheduleSummary: 'Thứ 3, 5 · 19:00', linkedClassId: '00000000-0000-0000-0000-000000000701', linkedClassName: 'Lớp HSK 2 buổi tối', assignmentTemplates: [{ title: 'Ôn tập bài 1–3', description: 'Củng cố từ vựng và mẫu câu.', durationMinutes: 30, passScore: 70, questionIds: ['00000000-0000-0000-0000-000000000801'] }], createdAt: '2026-11-01T10:00:00Z' },
      { id: secondPackageId, teacherId: '00000000-0000-0000-0000-000000000302', teacherName: 'Minh Trần', title: 'Nền tảng HSK 1', description: 'Làm quen từ vựng, phát âm và cấu trúc câu cơ bản.', hskLevelId: 'level-hsk-1', courseId: null, courseTitle: null, status: 'PUBLISHED', version: 1, feeVnd: 800000, totalSessions: 8, scheduleSummary: '', linkedClassId: null, linkedClassName: null, assignmentTemplates: [], createdAt: '2026-11-02T10:00:00Z' },
    ]);
    return json({});
  });
  return calls;
}

test('Student scoped theme applies Admin burgundy through the rebuilt package workspace', async ({ page }) => {
  const calls = await installPackageFixtures(page);
  await page.goto('/ZhongWenHub/packages');
  await expect(page.getByRole('heading', { name: 'Gói học tập', exact: true })).toBeVisible();
  await page.screenshot({ path: `/tmp/ds01-packages-after-${test.info().project.name}.png`, fullPage: true });
  const colors = await page.evaluate(() => Object.fromEntries(
    ['.student-app-shell', '.student-app-header', '.student-sidebar-scroll button[aria-current="page"]', '.bottom-nav-item.active', '.package-card', '.package-card .packages-button-primary', '.ai-tutor-floating-btn']
      .map((selector) => {
        const element = document.querySelector<HTMLElement>(selector);
        const style = element ? getComputedStyle(element) : null;
        return [selector, style ? { color: style.color, background: style.backgroundColor, border: style.borderColor, boxShadow: style.boxShadow } : null];
      }),
  ));
  console.log(JSON.stringify({ colors, calls }, null, 2));
  expect(colors['.student-sidebar-scroll button[aria-current="page"]']?.color).toBe('rgb(100, 38, 56)');
  expect(colors['.student-app-shell']?.background).toBe('rgb(247, 244, 242)');
  expect(colors['.package-card .packages-button-primary']?.background).toBe('rgb(100, 38, 56)');
  expect(colors['.ai-tutor-floating-btn']?.background).toBe('rgb(100, 38, 56)');
  expect(colors['.ai-tutor-floating-btn']?.boxShadow).toBe('none');
  expect(await page.locator('.student-app-shell').evaluate((node) => getComputedStyle(node).getPropertyValue('--ring-focus').trim())).toBe('rgba(100, 38, 56, 0.18)');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim())).toBe('#E60012');
  await page.getByRole('button', { name: /Hỏi AI/ }).click();
  await expect(page.getByRole('dialog', { name: 'Trợ giảng AI ZhongWen' })).toBeVisible();
  expect(await page.locator('.ai-tutor-drawer').evaluate((node) => getComputedStyle(node).getPropertyValue('--primary').trim())).toBe('#642638');
  expect(calls).toContain('GET /api/v1/teaching-packages');
});
