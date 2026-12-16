import { test, expect, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiBaseUrl, apiUrl } from './helpers/api-url';
import { approveClass, authHeaders, classPeriod, configureWeeklySchedule, dateInput, enrollFreeClass, createApprovedClass } from './helpers/unified-class-fixture';

const BASE = '/ZhongWenHub';
let createdClassId: string;
let createdClassName: string;
let teacherBCredential: { email: string; password: string };

async function login(page: Page, credential: { email: string; password: () => string }): Promise<string> {
  await page.goto(`${BASE}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(credential.email);
  await page.locator('input[type="password"]').fill(credential.password());
  const loginResponsePromise = page.waitForResponse((response) => response.url().includes('/api/v1/auth/login') && response.request().method() === 'POST');
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 15000 });
  const body = await (await loginResponsePromise).json() as { accessToken?: string; AccessToken?: string };
  const token = body.accessToken || body.AccessToken || '';
  expect(token, 'capture access token from the real authenticated login response in memory only').not.toBe('');
  return token;
}

test.describe('P04 classes, schedule and attendance (isolated Testing database)', () => {
  test.describe.configure({ mode: 'serial' });
  test('P04 preflight database guard', async ({ request }) => {
    const db = await verifyTestDatabaseOrThrow(request);
    expect(db.isTestDatabase).toBe(true);
  });

  test('P04-01 create and edit class through teacher UI', async ({ page, request }) => {
    const teacherToken = await login(page, testCredentials.teacher);
    const initialClasses = page.waitForResponse((response) =>
      response.url().includes('/api/v1/teacher/classes') && response.request().method() === 'GET' && response.ok(),
      { timeout: 10000 },
    );
    await page.goto(`${BASE}/management/teacher/classes`);
    await initialClasses;
    await expect(page.getByRole('heading', { name: 'Lớp học', exact: true })).toBeVisible({ timeout: 15000 });
    const name = `P04 QA ${Date.now()}`;
    createdClassName = name;
    await page.getByRole('button', { name: 'Tạo lớp', exact: true }).click();
    await page.getByLabel('Tên lớp', { exact: true }).fill(name);
    await page.getByLabel('Cấp độ HSK').selectOption('level-hsk-1');
    await page.getByLabel('Học phí (VND)').fill('0');
    await page.getByLabel('Số buổi').fill('10');
    const dateInputs = page.locator('input[type="date"]');
    await expect(dateInputs).toHaveCount(2);
    const period = classPeriod();
    const firstSaturday = new Date(period.start);
    firstSaturday.setDate(firstSaturday.getDate() + ((6 - firstSaturday.getDay() + 7) % 7));
    await dateInputs.nth(0).fill(period.startDate);
    await dateInputs.nth(1).fill(period.endDate);
    const created = page.waitForResponse(r => r.url().includes('/teacher/packages') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tạo bản nháp' }).click();
    const createdResponse = await created;
    expect(createdResponse.status()).toBe(201);
    const { id: packageId } = await createdResponse.json() as { id: string };
    const card = page.locator('article.tpkg-package', { hasText: name });
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByRole('button', { name: /Chỉnh sửa/i }).click();
    await page.getByLabel('Mô tả').fill('P04 QA edited');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(card.getByText('P04 QA edited')).toBeVisible();
    createdClassId = await approveClass(request, packageId, teacherToken);
    const studentToken = await enrollFreeClass(request, packageId);
    await configureWeeklySchedule(request, createdClassId, teacherToken);
    await page.reload();
    await card.getByRole('link', { name: 'Quản lý lớp' }).click();
    await expect(page.getByRole('heading', { name }).first()).toBeVisible({ timeout: 15000 });
    expect(page.url()).toContain(`/classes/${createdClassId}`);
    await page.getByRole('tab', { name: /Học viên|Students/i }).click();
    const studentEmail = testCredentials.student.email;
    await expect(page.getByRole('table').getByText(studentEmail).first()).toBeVisible({ timeout: 15000 });
    const enrollmentRows = page.getByRole('table').locator('tbody tr');
    const enrollmentCount = await enrollmentRows.count();
    const duplicate = await page.request.post(apiUrl(`/teaching-packages/${packageId}/enroll`), { headers: authHeaders(studentToken), data: {} });
    expect([400, 409]).toContain(duplicate.status());
    await page.reload();
    await page.getByRole('tab', { name: /Học viên|Students/i }).click();
    await expect(enrollmentRows).toHaveCount(enrollmentCount);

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
    const firstSessionDate = dateInput(firstSaturday);
    await page.reload();
    await expect(page.getByText(/Thời Khóa Biểu|Lịch Dạy/i).first()).toBeVisible();

    // Use the actual generated session date (the template may be a future
    // weekday) for attendance, then reopen after its save/close cycle and edit.
    await page.getByRole('tab', { name: /Điểm danh/i }).click();
    await page.getByRole('button', { name: /Ghi nhận điểm danh/i }).click();
    const attendance = page.getByRole('dialog');
    await attendance.getByLabel(/Ngày học/i).fill(firstSessionDate!);
    await expect(attendance.getByText(testCredentials.student.email)).toBeVisible({ timeout: 10000 });
    await attendance.getByRole('button', { name: 'Có mặt', exact: true }).click();
    await attendance.getByRole('button', { name: /Lưu điểm danh/i }).click();
    await expect(attendance.getByText(/Đã lưu dữ liệu điểm danh thành công/i)).toBeVisible();
    await page.waitForTimeout(1100);
    await page.reload();
    await page.getByRole('tab', { name: /Điểm danh/i }).click();
    await page.getByRole('button', { name: /Ghi nhận điểm danh/i }).click();
    const editAttendance = page.getByRole('dialog');
    await editAttendance.getByLabel(/Ngày học/i).fill(firstSessionDate);
    await expect(editAttendance.getByText(testCredentials.student.email)).toBeVisible({ timeout: 10000 });
    await expect(editAttendance.getByRole('button', { name: 'Có mặt', exact: true })).toHaveCSS('border-color', /5, 150, 105/);
    await editAttendance.getByRole('button', { name: /Đi muộn/i }).click();
    await expect(editAttendance.getByRole('button', { name: /Đi muộn/i })).toHaveCSS('border-color', /217, 119, 6/);
    const lateAttendanceResponse = page.waitForResponse((response) =>
      response.url().includes(`/teacher/classes/${createdClassId}/attendance`) && response.request().method() === 'POST',
    );
    await editAttendance.getByRole('button', { name: /Lưu điểm danh/i }).click();
    const savedLateAttendance = await lateAttendanceResponse;
    const savedLateBody = await savedLateAttendance.text();
    expect(savedLateAttendance.ok(), `late attendance save failed: ${savedLateAttendance.status()} ${savedLateBody}`).toBe(true);
    expect(savedLateBody).toContain('LATE');
    await expect(editAttendance.getByText(/Đã lưu dữ liệu điểm danh thành công/i)).toBeVisible();
    await page.waitForTimeout(1100);
    await page.reload();
    await page.getByRole('tab', { name: /Điểm danh/i }).click();
    await page.getByRole('button', { name: /Ghi nhận điểm danh/i }).click();
    const finalAttendance = page.getByRole('dialog');
    await finalAttendance.getByLabel(/Ngày học/i).fill(firstSessionDate);
    await expect(finalAttendance.getByText(testCredentials.student.email)).toBeVisible({ timeout: 10000 });
    await expect(finalAttendance.getByRole('button', { name: /Đi muộn/i })).toHaveCSS('border-color', /217, 119, 6/);
  });

  test('P04-02 Admin creates an isolated Teacher B QA account through UI', async ({ page }) => {
    await login(page, testCredentials.admin);
    await page.goto(`${BASE}/management/admin/users`);
    await page.getByRole('button', { name: /Thêm người dùng/i }).click();
    const dialog = page.getByRole('dialog', { name: /Thêm tài khoản người dùng/i });
    teacherBCredential = {
      email: `p04.teacherb.${Date.now()}@zhongwenhub.test`,
      password: `Qa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}!`,
    };
    await dialog.locator('input[type="text"]').first().fill('P04 QA Teacher B');
    await dialog.locator('input[type="email"]').fill(teacherBCredential.email);
    await dialog.locator('select').first().selectOption('TEACHER');
    await dialog.locator('input[type="password"]').fill(teacherBCredential.password);
    await dialog.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15000 });
  });

  test('P04-02 class detail tabs render schedule and attendance UI', async ({ page }) => {
    await login(page, testCredentials.teacher);
    // Use the real ID captured from the preceding browser creation workflow.
    // List pagination/search state is incidental and can hide a valid owned row.
    await page.goto(`${BASE}/management/teacher/classes/${createdClassId}`);
    await expect(page).toHaveURL(new RegExp(`/classes/${createdClassId}`));
    await expect(page.getByRole('heading', { name: createdClassName }).first()).toBeVisible();
    await page.getByRole('tab', { name: /Lịch Dạy/i }).click();
    await expect(page.getByText(/Lịch Dạy/)).toBeVisible();
    await page.getByRole('tab', { name: /Điểm danh/i }).click();
    await expect(page.getByText(/Điểm danh lớp/i)).toBeVisible();
  });

  test('P04-03 active enrolled class cannot be archived and remains visible', async ({ page }) => {
    expect(createdClassId).toBeTruthy();
    await login(page, testCredentials.teacher);
    await page.goto(`${BASE}/management/teacher/classes/${createdClassId}`);
    await expect(page.getByRole('heading', { name: createdClassName }).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Lưu trữ lớp/i }).click();
    const dialog = page.getByRole('dialog', { name: /Xác nhận lưu trữ lớp học/i });
    await dialog.getByRole('button', { name: 'Lưu trữ lớp', exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(new RegExp(`/classes/${createdClassId}`));
    await page.reload();
    await expect(page.getByRole('heading', { name: createdClassName }).first()).toBeVisible({ timeout: 15000 });
  });

  test('P04-03 eligible empty class archives through UI and stays archived after refresh', async ({ page, request }) => {
    const token = await login(page, testCredentials.teacher);
    const archiveName = `P04 Archive QA ${Date.now()}`;
    const { classId: archiveId } = await createApprovedClass(request, token, archiveName);
    await page.goto(`${BASE}/management/teacher/classes/${archiveId}`);
    await expect(page.getByRole('heading', { name: archiveName }).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Lưu trữ lớp/i }).click();
    const dialog = page.getByRole('dialog', { name: /Xác nhận lưu trữ lớp học/i });
    await dialog.getByRole('button', { name: 'Lưu trữ lớp', exact: true }).click();
    await expect(page).toHaveURL(new RegExp('/management/teacher/classes$'), { timeout: 15000 });
    await page.reload();
    const archivedCard = page.locator('article.tpkg-package', { hasText: archiveName });
    await expect(archivedCard.getByText('Đã lưu trữ')).toBeVisible({ timeout: 15000 });
    const archivedDetail = await page.request.get(`${apiBaseUrl()}/teacher/classes/${archiveId}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(archivedDetail.ok(), await archivedDetail.text()).toBe(true);
    const archivedBody = await archivedDetail.json();
    expect(archivedBody.classInfo.status).toBe('ARCHIVED');
  });

  test('P04-04 Teacher B cannot read or mutate Teacher A class', async ({ page }) => {
    expect(teacherBCredential?.email).toBeTruthy();
    const token = await login(page, { email: teacherBCredential.email, password: () => teacherBCredential.password });
    const headers = { Authorization: `Bearer ${token}` };
    const detail = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}`, { headers });
    expect([403, 404]).toContain(detail.status());
    const update = await page.request.put(`${apiBaseUrl()}/teacher/classes/${createdClassId}`, {
      headers, data: { name: 'Unauthorized P04 mutation' },
    });
    expect([403, 404]).toContain(update.status());
    const schedule = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/schedules`, { headers });
    expect([403, 404]).toContain(schedule.status());
    const ownerReauth = await page.request.post(apiUrl('/auth/login'), { data: { usernameOrEmail: testCredentials.teacher.email, password: testCredentials.teacher.password() } });
    expect(ownerReauth.ok(), await ownerReauth.text()).toBe(true);
    const ownerAuth = await ownerReauth.json() as { accessToken?: string; AccessToken?: string };
    const ownerHeaders = { Authorization: `Bearer ${ownerAuth.accessToken || ownerAuth.AccessToken}` };
    const membersBefore = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/members`, { headers: ownerHeaders });
    expect(membersBefore.ok(), await membersBefore.text()).toBe(true);
    const schedulesBefore = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/schedules`, { headers: ownerHeaders });
    expect(schedulesBefore.ok(), await schedulesBefore.text()).toBe(true);
    const attendanceBefore = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/attendance`, { headers: ownerHeaders });
    expect(attendanceBefore.ok(), await attendanceBefore.text()).toBe(true);
    const confirm = await page.request.post(`${apiBaseUrl()}/teacher/classes/${createdClassId}/schedules/confirm`, { headers });
    expect([403, 404]).toContain(confirm.status());
    const scheduleUpdate = await page.request.put(`${apiBaseUrl()}/teacher/classes/${createdClassId}/schedules`, { headers, data: [] });
    expect([403, 404]).toContain(scheduleUpdate.status());
    const enrollment = await page.request.post(`${apiBaseUrl()}/teacher/classes/${createdClassId}/members`, { headers, data: { studentIdentifier: testCredentials.studentB.email } });
    expect([403, 404]).toContain(enrollment.status());
    const attendance = await page.request.post(`${apiBaseUrl()}/teacher/classes/${createdClassId}/attendance`, { headers, data: { attendanceDate: new Date().toISOString(), records: [] } });
    expect([403, 404]).toContain(attendance.status());
    const archive = await page.request.post(`${apiBaseUrl()}/teacher/classes/${createdClassId}/archive`, { headers });
    expect([403, 404]).toContain(archive.status());
    const membersAfter = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/members`, { headers: ownerHeaders });
    expect(membersAfter.ok(), await membersAfter.text()).toBe(true);
    expect((await membersAfter.json()).length).toBe((await membersBefore.json()).length);
    const schedulesAfter = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/schedules`, { headers: ownerHeaders });
    expect(schedulesAfter.ok(), await schedulesAfter.text()).toBe(true);
    expect((await schedulesAfter.json()).length).toBe((await schedulesBefore.json()).length);
    const attendanceAfter = await page.request.get(`${apiBaseUrl()}/teacher/classes/${createdClassId}/attendance`, { headers: ownerHeaders });
    expect(attendanceAfter.ok(), await attendanceAfter.text()).toBe(true);
    expect((await attendanceAfter.json()).length).toBe((await attendanceBefore.json()).length);
  });

  test('P04-05 student and teacher role authorization remains enforced', async ({ page }) => {
    const token = await login(page, testCredentials.student);
    const response = await page.request.get(apiUrl('/teacher/classes'), { headers: { Authorization: `Bearer ${token}` } });
    expect([401, 403]).toContain(response.status());
  });

  test('P04-06 enrolled Student sees the created class and schedule; outsider is denied', async ({ browser }) => {
    expect(createdClassId, 'use the actual ClassId from Teacher UI workflow').toBeTruthy();
    const studentContext = await browser.newContext();
    const studentPage = await studentContext.newPage();
    const studentToken = await login(studentPage, testCredentials.student);
    const initialClassesResponse = await studentPage.request.get(apiUrl('/teacher/my-enrolled-classes'), {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const initialClassesBody = await initialClassesResponse.text();
    expect(initialClassesResponse.ok(), initialClassesBody).toBe(true);
    expect(JSON.parse(initialClassesBody).some((item: { id: string }) => item.id === createdClassId), `enrollment API omitted the created ClassId ${createdClassId}: ${initialClassesBody}`).toBe(true);
    // The student sidebar uses navigation buttons rather than anchors. Enter the
    // registered student route directly; the subsequent class open/refresh is
    // exercised in the real authenticated browser context.
    await studentPage.goto(`${BASE}/classes?tab=mine`);
    await expect(studentPage).toHaveURL(/\/classes(?:[/?#]|$)/, { timeout: 10000 });
    await expect(studentPage.getByText(createdClassName, { exact: true }).first()).toBeVisible({ timeout: 15000 });
    await studentPage.getByText(createdClassName, { exact: true }).first().click();
    await expect(studentPage.getByText(createdClassName, { exact: true }).first()).toBeVisible();
    await expect(studentPage.getByText(/Lịch|Thứ/i).first()).toBeVisible();
    const outsiderContext = await browser.newContext();
    const outsiderPage = await outsiderContext.newPage();
    const outsiderToken = await login(outsiderPage, testCredentials.studentB);
    await outsiderPage.goto(`${BASE}/classes?tab=mine`);
    await expect(outsiderPage.getByText(createdClassName, { exact: true })).toHaveCount(0);
    const denied = await outsiderPage.request.get(`${apiBaseUrl()}/teacher/my-enrolled-classes/${createdClassId}`, { headers: { Authorization: `Bearer ${outsiderToken}` } });
    expect([403, 404]).toContain(denied.status());
    const permitted = await studentPage.request.get(`${apiBaseUrl()}/teacher/my-enrolled-classes/${createdClassId}`, { headers: { Authorization: `Bearer ${studentToken}` } });
    expect(permitted.ok(), await permitted.text()).toBe(true);
    await outsiderContext.close();
    await studentContext.close();
  });
});
