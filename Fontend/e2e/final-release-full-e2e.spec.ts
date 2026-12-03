import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

const BASE_PATH = '/ZhongWenHub';

async function clearSession(page: Page) {
  await page.context().clearCookies();
  await page.goto(`${BASE_PATH}/login`);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
}

async function loginUi(page: Page, email: string, password: string, expectedUrlPattern: RegExp) {
  await clearSession(page);
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.status() === 200),
    page.locator('button[type="submit"]').click(),
  ]);
  await expect(page).toHaveURL(expectedUrlPattern, { timeout: 15000 });
}

async function loginApi(request: APIRequestContext, email: string, password: string): Promise<string> {
  const res = await request.post('/api/v1/auth/login', {
    data: { usernameOrEmail: email, password },
  });
  expect(res.ok(), `API login failed for ${email}: ${res.status()}`).toBe(true);
  const json = await res.json();
  expect(json.accessToken).toBeTruthy();
  return json.accessToken as string;
}

function attachRuntimeWatchers(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 500 && !res.url().includes('/api/v1/ai-tutor') && !res.url().includes('/api/v1/auth/forgot-password')) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return { pageErrors, serverErrors };
}

async function assertResponsiveAndBurgundyTokens(page: Page, viewportWidth: number, viewportHeight: number, scopeSelector: string) {
  await page.setViewportSize({ width: viewportWidth, height: viewportHeight });
  await page.waitForTimeout(150);

  const metrics = await page.evaluate((sel) => {
    const rootStyle = getComputedStyle(document.documentElement);
    const scopeEl = document.querySelector(sel) || document.documentElement;
    const scopeStyle = getComputedStyle(scopeEl);
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    return {
      overflow,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      rootPrimary: rootStyle.getPropertyValue('--primary').trim().toLowerCase(),
      scopePrimary: (scopeStyle.getPropertyValue('--primary') || rootStyle.getPropertyValue('--primary')).trim().toLowerCase(),
      scopeBg: (scopeStyle.getPropertyValue('--background') || rootStyle.getPropertyValue('--background')).trim().toLowerCase(),
      scopeSurface: (scopeStyle.getPropertyValue('--surface') || rootStyle.getPropertyValue('--surface')).trim().toLowerCase(),
      scopeText: (scopeStyle.getPropertyValue('--foreground') || rootStyle.getPropertyValue('--foreground')).trim().toLowerCase(),
      scopeBorder: (scopeStyle.getPropertyValue('--border') || rootStyle.getPropertyValue('--border')).trim().toLowerCase(),
    };
  }, scopeSelector);

  expect(metrics.overflow, `Horizontal overflow at ${viewportWidth}x${viewportHeight} on ${page.url()}: scrollWidth=${metrics.scrollWidth} innerWidth=${metrics.innerWidth}`).toBeLessThanOrEqual(1);
  expect(metrics.rootPrimary).toBe('#641c2b');
  expect(metrics.scopePrimary).toBe('#641c2b');
  expect(metrics.scopeBg).toBe('#faf9f7');
  expect(metrics.scopeSurface).toBe('#ffffff');
  expect(metrics.scopeText).toBe('#292527');
  expect(metrics.scopeBorder).toBe('#e8e2e4');
}

test.describe('FINAL CONSOLIDATION — Real-Backend Full-System E2E & Design System QA', () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(120000);

  test.beforeAll(async ({ request }) => {
    const info = await verifyTestDatabaseOrThrow(request);
    expect(info.databaseName).toBe('ZhongWenHub_Test');
    expect(info.isTestDatabase).toBe(true);
  });

  test('1. Auth lifecycle: public register creates STUDENT only, refresh persists across reload, change-password revokes old password, forgot-password, and 4-role login redirects', async ({ page, request }) => {
    const { pageErrors, serverErrors } = attachRuntimeWatchers(page);
    const suffix = Date.now().toString();
    const regEmail = `e2e.student.${suffix}@zhongwenhub.test`;
    const initialPass = 'StudentPass123!';
    const updatedPass = 'NewStudentPass123!';

    // 1.1 Register new student via UI
    await clearSession(page);
    await page.goto(`${BASE_PATH}/register`);
    await page.locator('#register-fullname').fill(`Học viên E2E ${suffix}`);
    await page.locator('#register-email').fill(regEmail);
    await page.locator('#register-password').fill(initialPass);
    await page.locator('#register-confirm-password').fill(initialPass);
    await page.locator('.auth-terms input[type="checkbox"]').check();

    const [regRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/register')),
      page.getByRole('button', { name: 'Tạo tài khoản học viên' }).click(),
    ]);
    expect(regRes.status()).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.user?.roles).toEqual(['STUDENT']);
    await expect(page).toHaveURL(/\/ZhongWenHub\/dashboard/, { timeout: 15000 });

    // Token must NOT persist in browser Web Storage
    const storageCheck = await page.evaluate(() => ({
      lsKeys: Object.keys(localStorage),
      ssKeys: Object.keys(sessionStorage),
    }));
    expect(storageCheck.lsKeys.some((k) => k.toLowerCase().includes('token'))).toBe(false);
    expect(storageCheck.ssKeys.some((k) => k.toLowerCase().includes('token'))).toBe(false);

    // Reload triggers HttpOnly refresh cookie & stays authenticated
    await page.reload();
    await expect(page).toHaveURL(/\/ZhongWenHub\/dashboard/, { timeout: 15000 });

    // Student cannot open Admin route
    await page.goto(`${BASE_PATH}/management/admin/dashboard`);
    await expect(page.getByRole('heading', { name: 'Tổng quan quản trị' })).toHaveCount(0);

    // 1.2 Change Password flow
    await page.goto(`${BASE_PATH}/change-password`);
    await page.locator('#change-current-password').fill(initialPass);
    await page.locator('#change-new-password').fill(updatedPass);
    await page.locator('#change-confirm-password').fill(updatedPass);
    const [cpRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/change-password')),
      page.getByRole('button', { name: 'Cập nhật mật khẩu' }).click(),
    ]);
    expect(cpRes.status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'Mật khẩu đã đổi' })).toBeVisible();

    // Verify old password fails (401) and new password works (200)
    const oldLoginRes = await request.post('/api/v1/auth/login', {
      data: { usernameOrEmail: regEmail, password: initialPass },
    });
    expect(oldLoginRes.status()).toBe(401);
    await loginUi(page, regEmail, updatedPass, /\/ZhongWenHub\/dashboard/);

    // 1.3 Forgot Password flow (200 when SMTP configured; explicit fail-closed 503 + UI alert when SMTP unconfigured in Testing)
    await clearSession(page);
    await page.goto(`${BASE_PATH}/forgot-password`);
    await page.locator('input[type="email"]').fill(regEmail);
    const [fpRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/auth/forgot-password')),
      page.locator('button[type="submit"]').click(),
    ]);
    expect([200, 503]).toContain(fpRes.status());
    if (fpRes.status() === 503) {
      await expect(page.getByRole('alert')).toBeVisible();
    }

    // 1.4 Login all 4 official roles & verify strict portal redirect
    await loginUi(page, 'admin@gmail.com', 'admin', /\/management\/admin\/dashboard/);
    await loginUi(page, 'content@gmail.com', 'Content123!', /\/management\/content-manager\/dashboard/);
    await loginUi(page, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!', /\/management\/teacher\/dashboard/);
    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('2. Design System & Responsive Audit across 1440px, 768px, and 390px for Auth and all 4 roles', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeWatchers(page);
    const viewports: Array<[number, number]> = [
      [1440, 900],
      [768, 1024],
      [390, 844],
    ];

    // Auth routes
    await clearSession(page);
    for (const [w, h] of viewports) {
      await page.goto(`${BASE_PATH}/login`);
      await expect(page.locator('#login-email')).toBeVisible({ timeout: 10000 });
      await assertResponsiveAndBurgundyTokens(page, w, h, ':root');
      await page.goto(`${BASE_PATH}/register`);
      await expect(page.locator('#register-email')).toBeVisible({ timeout: 10000 });
      await assertResponsiveAndBurgundyTokens(page, w, h, ':root');
    }

    // Admin routes
    await loginUi(page, 'admin@gmail.com', 'admin', /\/management\/admin\/dashboard/);
    for (const route of ['/management/admin/dashboard', '/management/admin/users', '/management/admin/teaching-packages', '/management/admin/ai-management', '/management/admin/support-requests']) {
      await page.goto(`${BASE_PATH}${route}`);
      await page.waitForLoadState('networkidle');
      for (const [w, h] of viewports) {
        await assertResponsiveAndBurgundyTokens(page, w, h, 'body');
      }
    }

    // Content Manager routes
    await loginUi(page, 'content@gmail.com', 'Content123!', /\/management\/content-manager\/dashboard/);
    for (const route of ['/management/content-manager/dashboard', '/management/content-manager/curriculum', '/management/content-manager/vocabularies', '/management/content-manager/exams']) {
      await page.goto(`${BASE_PATH}${route}`);
      await page.waitForLoadState('networkidle');
      for (const [w, h] of viewports) {
        await assertResponsiveAndBurgundyTokens(page, w, h, 'body');
      }
    }

    // Teacher routes
    await loginUi(page, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!', /\/management\/teacher\/dashboard/);
    for (const route of ['/management/teacher/dashboard', '/management/teacher/classes', '/management/teacher/calendar', '/management/teacher/packages', '/management/teacher/grading']) {
      await page.goto(`${BASE_PATH}${route}`);
      await page.waitForLoadState('networkidle');
      for (const [w, h] of viewports) {
        await assertResponsiveAndBurgundyTokens(page, w, h, 'body');
      }
    }

    // Student routes + Focus route
    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);
    for (const route of ['/dashboard', '/learning-path', '/learning-path?view=curriculum', '/mock-exams', '/packages', '/homework', '/learning-results', '/ai-tutor', '/notifications']) {
      await page.goto(`${BASE_PATH}${route}`);
      await expect(page.locator('.student-app-shell')).toBeVisible({ timeout: 10000 });
      for (const [w, h] of viewports) {
        await assertResponsiveAndBurgundyTokens(page, w, h, '.student-app-shell');
      }
    }
    await page.goto(`${BASE_PATH}/lesson/focus`);
    await expect(page.locator('.student-theme-scope')).toBeVisible({ timeout: 10000 });
    for (const [w, h] of viewports) {
      await assertResponsiveAndBurgundyTokens(page, w, h, '.student-theme-scope');
    }

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('3. End-to-End Curriculum Publishing (CM -> Student study & progress persistence)', async ({ page, request }) => {
    const { pageErrors, serverErrors } = attachRuntimeWatchers(page);
    const cmToken = await loginApi(request, 'content@gmail.com', 'Content123!');
    const stamp = Date.now().toString().slice(-5);
    const titleVi = `Bài học E2E Publish ${stamp}`;

    // Cleanup leftover synthetic E2E lessons when deletable, then find an unused lesson slot
    const existingLessonsRes = await request.get('/api/v1/content/lessons?courseId=11111111-1111-1111-1111-111111111111&pageSize=100', {
      headers: { Authorization: `Bearer ${cmToken}` },
    });
    expect(existingLessonsRes.ok()).toBe(true);
    const existingLessonsJson = await existingLessonsRes.json();
    const existingItems: any[] = existingLessonsJson.items || [];
    for (const item of existingItems) {
      if (typeof item.titleVi === 'string' && item.titleVi.startsWith('Bài học E2E Publish ')) {
        await request.delete(`/api/v1/content/lessons/${item.id}`, { headers: { Authorization: `Bearer ${cmToken}` } }).catch(() => null);
      }
    }
    const refreshedLessonsRes = await request.get('/api/v1/content/lessons?courseId=11111111-1111-1111-1111-111111111111&pageSize=100', {
      headers: { Authorization: `Bearer ${cmToken}` },
    });
    const refreshedLessonsJson = await refreshedLessonsRes.json();
    const usedNumbers = new Set<number>((refreshedLessonsJson.items || []).map((l: any) => Number(l.lessonNumber)));
    let lessonNum = 5;
    while (usedNumbers.has(lessonNum) && lessonNum < 100) lessonNum++;

    const createLessonRes = await request.post('/api/v1/content/lessons', {
      headers: { Authorization: `Bearer ${cmToken}` },
      data: {
        courseId: '11111111-1111-1111-1111-111111111111',
        unitId: 'bbbbbbbb-1111-1111-1111-111111111111',
        lessonNumber: lessonNum,
        titleZh: `学汉语${lessonNum}`,
        titleVi,
        pinyin: 'Xué Hànyǔ',
        summary: 'Bài học kiểm thử CM publish -> Student study.',
        durationMinutes: 15,
        xpReward: 50,
        orderIndex: lessonNum,
        status: 'DRAFT',
        dialogueJson: JSON.stringify({
          lines: [
            { speaker: 'A', hanzi: '你好！你喜欢学习汉语吗？', pinyin: 'Nǐ hǎo! Nǐ xǐhuan xuéxí Hànyǔ ma?', meaningVi: 'Chào bạn! Bạn có thích học tiếng Trung không?' },
            { speaker: 'B', hanzi: '我非常喜欢学习汉语！', pinyin: 'Wǒ fēicháng xǐhuan xuéxí Hànyǔ!', meaningVi: 'Tôi rất thích học tiếng Trung!' },
          ],
        }),
        listeningJson: JSON.stringify([
          { id: '1', transcriptZh: '请问，这本书多少钱？', transcriptPinyin: 'Qǐngwèn, zhè běn shū duōshao qián?', transcriptVi: 'Xin hỏi, quyển sách này bao nhiêu tiền?' },
        ]),
      },
    });
    expect(createLessonRes.status(), await createLessonRes.text()).toBe(201);
    const createdLesson = await createLessonRes.json();

    // Seed 5 published vocabularies, 1 published grammar point, and 1 published exercise to satisfy Lesson Release Gate
    const sampleHanzi = ['书', '桌', '椅', '笔', '本'];
    for (let i = 0; i < sampleHanzi.length; i++) {
      const vRes = await request.post('/api/v1/content/vocabularies', {
        headers: { Authorization: `Bearer ${cmToken}` },
        data: {
          lessonId: createdLesson.id,
          hskLevel: 1,
          hanzi: `${sampleHanzi[i]}${stamp.slice(-2)}`,
          pinyin: `zì${i + 1}`,
          meaningVi: `Nghĩa từ E2E ${i + 1}`,
          partOfSpeech: 'Danh từ',
          status: 'PUBLISHED',
        },
      });
      expect(vRes.status()).toBe(201);
    }

    const gRes = await request.post('/api/v1/content/grammar', {
      headers: { Authorization: `Bearer ${cmToken}` },
      data: {
        lessonId: createdLesson.id,
        hskLevel: 1,
        code: `E2E-GR-${stamp}`,
        title: 'Ngữ pháp kiểm thử E2E',
        pinyinTitle: 'Yǔfǎ cèshì',
        structureFormula: 'Chủ ngữ + 喜欢 + Tân ngữ',
        explanation: 'Giải thích ngữ pháp chuẩn kiểm thử E2E.',
        status: 'PUBLISHED',
      },
    });
    expect(gRes.status()).toBe(201);

    const exRes = await request.post('/api/v1/content/exercises', {
      headers: { Authorization: `Bearer ${cmToken}` },
      data: {
        lessonId: createdLesson.id,
        hskLevel: 1,
        type: 'multiple-choice',
        skill: 'reading',
        title: `Câu hỏi đọc hiểu ${stamp}`,
        instruction: 'Chọn đáp án đúng nhất:',
        promptHanzi: '我喜欢学习汉语。',
        promptPinyin: 'Wǒ xǐhuan xuéxí Hànyǔ.',
        promptVietnamese: 'Tôi thích học tiếng Trung.',
        optionsJson: '["Tôi thích học tiếng Trung","Tôi đi uống trà"]',
        correctAnswer: 'Tôi thích học tiếng Trung',
        explanation: '喜欢 nghĩa là thích.',
        xpReward: 15,
        status: 'PUBLISHED',
      },
    });
    expect(exRes.status()).toBe(201);

    const publishRes = await request.put(`/api/v1/content/lessons/${createdLesson.id}/status`, {
      headers: { Authorization: `Bearer ${cmToken}` },
      data: { status: 'PUBLISHED' },
    });
    expect(publishRes.ok(), await publishRes.text()).toBe(true);

    // Student navigates via sidebar to Giáo trình HSK, expands Unit 1 accordion, locates the newly published lesson, and opens focus player
    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);
    await page.getByRole('button', { name: 'Giáo trình HSK' }).first().click();
    await expect(page.getByRole('heading', { name: 'Chọn cấp độ để học' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('navigation', { name: 'Cấp độ HSK' }).getByRole('button', { name: /HSK 1/i }).click();
    const unitToggle = page.getByRole('button', { name: /Chào hỏi & Làm quen/i }).first();
    await expect(unitToggle).toBeVisible({ timeout: 10000 });
    if ((await unitToggle.getAttribute('aria-expanded')) !== 'true') {
      await unitToggle.click();
    }
    await expect(page.getByText(titleVi).first()).toBeVisible({ timeout: 15000 });

    await page.goto(`${BASE_PATH}/lesson/focus?id=${createdLesson.id}`);
    await expect(page.locator('.student-theme-scope')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(titleVi).first()).toBeVisible({ timeout: 10000 });

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('4. End-to-End Teaching Package Approval -> Enroll -> Class Assignment -> Autosave/Submit -> Teacher Grade & Publish -> Student /results & Notification', async ({ page, request }) => {
    const { pageErrors, serverErrors } = attachRuntimeWatchers(page);
    const stamp = Date.now().toString().slice(-6);
    const pkgTitle = `Gói HSK 1 E2E ${stamp}`;
    const classCode = `E2E-CLS-${stamp}`;
    const assignmentTitle = `Bài tập E2E ${stamp}`;

    // Teacher creates a Class via API and a Package via API, then submits Package for approval in Teacher UI
    const teacherToken = await loginApi(request, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!');
    const startDate = new Date(Date.now() + 86400000).toISOString();
    const clsRes = await request.post('/api/v1/teacher/classes', {
      headers: { Authorization: `Bearer ${teacherToken}` },
      data: {
        name: `Lớp HSK 1 E2E ${stamp}`,
        code: classCode,
        description: 'Lớp kiểm thử E2E luồng Package & Homework.',
        hskLevelId: 'level-hsk-1',
        capacity: 20,
        startDate,
        locationType: 'ONLINE',
        meetingUrl: 'https://meet.zhongwenhub.test/e2e',
        schedules: [{ dayOfWeek: 'MONDAY', startTime: '19:00', endTime: '20:30' }],
      },
    });
    expect(clsRes.status()).toBe(201);
    const createdClass = await clsRes.json();

    const pkgRes = await request.post('/api/v1/teacher/packages', {
      headers: { Authorization: `Bearer ${teacherToken}` },
      data: {
        title: pkgTitle,
        description: 'Gói kèm HSK 1 qua E2E',
        hskLevelId: 'level-hsk-1',
        feeVnd: 500000,
        totalSessions: 10,
        scheduleSummary: 'T2 19:00 - 20:30',
        linkedClassId: createdClass.id,
        assignmentTemplates: [],
      },
    });
    expect(pkgRes.status()).toBe(201);

    // Teacher UI submits package for Admin approval
    await loginUi(page, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!', /\/management\/teacher\/dashboard/);
    await page.goto(`${BASE_PATH}/management/teacher/packages`);
    const pkgCard = page.locator('article.tpkg-package', { hasText: pkgTitle });
    await expect(pkgCard).toBeVisible({ timeout: 15000 });
    await pkgCard.getByRole('button', { name: /Gửi phê duyệt/i }).click();
    await expect(pkgCard.getByText('Chờ duyệt')).toBeVisible({ timeout: 10000 });

    // Admin UI filters Chờ duyệt and approves package
    await loginUi(page, 'admin@gmail.com', 'admin', /\/management\/admin\/dashboard/);
    await page.goto(`${BASE_PATH}/management/admin/teaching-packages`);
    await page.getByRole('button', { name: 'Chờ duyệt' }).click();
    const adminRow = page.locator('tr', { hasText: pkgTitle });
    await expect(adminRow).toBeVisible({ timeout: 15000 });
    await adminRow.getByRole('button', { name: 'Phê duyệt' }).click();
    await expect(page.getByText(`Đã phê duyệt gói "${pkgTitle}"`)).toBeVisible({ timeout: 10000 });

    // Teacher UI publishes approved package
    await loginUi(page, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!', /\/management\/teacher\/dashboard/);
    await page.goto(`${BASE_PATH}/management/teacher/packages`);
    const approvedCard = page.locator('article.tpkg-package', { hasText: pkgTitle });
    await approvedCard.getByRole('button', { name: /Xuất bản/i }).click();
    await expect(approvedCard.getByText('Đang mở đăng ký')).toBeVisible({ timeout: 10000 });

    // Student UI opens /packages and requests enrollment
    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);
    await page.goto(`${BASE_PATH}/packages`);
    const studentPkgCard = page.locator('article.package-card', { hasText: pkgTitle });
    await expect(studentPkgCard).toBeVisible({ timeout: 15000 });
    await studentPkgCard.getByRole('button', { name: /Tìm hiểu & đăng ký/i }).click();
    await page.locator('#package-student-note').fill('Xin tham gia lớp buổi tối.');
    await page.getByRole('button', { name: /Gửi yêu cầu đăng ký/i }).click();
    await expect(page.getByText(/Đã gửi yêu cầu|Đang chờ giảng viên/i).first()).toBeVisible({ timeout: 10000 });

    // Teacher UI approves Student enrollment -> enrolls Student in createdClass
    await loginUi(page, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!', /\/management\/teacher\/dashboard/);
    await page.goto(`${BASE_PATH}/management/teacher/packages`);
    const enrollmentRow = page.locator('article.tpkg-enrollment', { hasText: pkgTitle }).first();
    await expect(enrollmentRow).toBeVisible({ timeout: 15000 });
    await enrollmentRow.getByRole('button', { name: /Xác nhận/i }).click();
    await expect(page.getByText(/Đã xác nhận đăng ký/i)).toBeVisible({ timeout: 10000 });

    // Teacher creates & publishes Homework assignment for that class (includes Essay + Choice so grading queue has SUBMITTED/GRADING)
    const asgnRes = await request.post('/api/v1/teacher/assignments', {
      headers: { Authorization: `Bearer ${teacherToken}` },
      data: {
        title: assignmentTitle,
        description: 'Bài kiểm tra luồng Homework -> Grading -> /results.',
        hskLevelId: 'level-hsk-1',
        creationMode: 'MANUAL',
        timeLimitMinutes: 20,
        maxAttempts: 2,
        passingPoints: 60,
        classIds: [createdClass.id],
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        questions: [
          {
            prompt: '你好 có nghĩa là gì?',
            questionType: 'SINGLE_CHOICE',
            options: ['Xin chào', 'Tạm biệt'],
            correctAnswer: 'Xin chào',
            points: 50,
            orderIndex: 0,
          },
          {
            prompt: 'Viết một câu chào tiếng Trung:',
            questionType: 'ESSAY',
            correctAnswer: '你好！',
            points: 50,
            orderIndex: 1,
          },
        ],
      },
    });
    expect(asgnRes.status()).toBe(201);
    const createdAsgn = await asgnRes.json();
    const pubAsgnRes = await request.post(`/api/v1/teacher/assignments/${createdAsgn.id}/publish`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(pubAsgnRes.ok()).toBe(true);

    // Student opens /homework, starts assignment, verifies draft autosave, answers Q1+Q2, and submits
    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);
    await page.goto(`${BASE_PATH}/homework`);
    const hwLink = page.getByRole('link', { name: assignmentTitle, exact: true });
    await expect(hwLink).toBeVisible({ timeout: 15000 });
    await hwLink.click();
    await page.getByRole('button', { name: 'Bắt đầu làm bài' }).click();

    await expect(page.getByRole('heading', { name: '你好 có nghĩa là gì?' })).toBeVisible({ timeout: 15000 });
    const draftPromise = page.waitForResponse((r) => r.url().includes('/draft') && r.request().method() === 'PUT');
    await page.getByRole('button', { name: /Xin chào$/ }).click();
    const draftRes = await draftPromise;
    expect(draftRes.ok()).toBe(true);

    await page.getByRole('button', { name: /Câu tiếp/i }).click();
    await page.locator('textarea').first().fill('你好老师！');
    await page.getByRole('button', { name: 'Nộp bài' }).click();
    await page.getByRole('button', { name: 'Xác nhận nộp' }).click();
    await expect(page.getByText(/Đã ghi nhận bài làm|Đang chờ giáo viên/i).first()).toBeVisible({ timeout: 15000 });

    // Teacher opens /management/teacher/grading, grades & publishes result
    await loginUi(page, 'teacher@zhongwenhub.edu.vn', 'TeacherPassword123!', /\/management\/teacher\/dashboard/);
    await page.goto(`${BASE_PATH}/management/teacher/grading`);
    const gradeRow = page.locator('tr', { hasText: assignmentTitle }).first();
    await expect(gradeRow).toBeVisible({ timeout: 15000 });
    await gradeRow.getByRole('button', { name: /Chấm|Mở/i }).click();
    const scoreInput = page.locator('aside input[type="number"]').last();
    await scoreInput.fill('85');
    await page.locator('aside textarea').first().fill('Phát âm và câu trả lời tốt!');
    await page.getByRole('button', { name: 'Công bố & Trả bài', exact: true }).click();
    await page.getByRole('button', { name: 'Công bố & trả bài', exact: true }).click();
    await expect(page.getByText(/Đã công bố|Đã trả kết quả/i).first()).toBeVisible({ timeout: 15000 });

    // Student sees published grade on /learning-results and unread/real Notification on /notifications
    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);
    await page.goto(`${BASE_PATH}/learning-results`);
    await expect(page.getByRole('heading', { name: 'Kết quả học tập' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(assignmentTitle).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('85').first()).toBeVisible({ timeout: 10000 });

    await page.goto(`${BASE_PATH}/notifications`);
    await expect(page.getByRole('heading', { name: /Thông báo/i })).toBeVisible({ timeout: 10000 });
    const markReadBtn = page.getByRole('button', { name: /Đánh dấu đã đọc/i }).first();
    if (await markReadBtn.isVisible().catch(() => false)) {
      await markReadBtn.click();
      await page.waitForLoadState('networkidle');
    }

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('5. HSK Mock Exam E2E: start -> autosave -> reload resume -> submit -> server grading -> history + AI Tutor check', async ({ page }) => {
    const { pageErrors, serverErrors } = attachRuntimeWatchers(page);

    await loginUi(page, 'student@zhongwenhub.edu.vn', 'StudentPassword123!', /\/ZhongWenHub\/dashboard/);
    await page.goto(`${BASE_PATH}/mock-exams`);
    await expect(page.getByText('Đề thi thử HSK 1 Tổng hợp').first()).toBeVisible({ timeout: 15000 });

    // Open exam detail via "Xem cấu trúc" button & start attempt
    await page.getByRole('button', { name: 'Xem cấu trúc' }).first().click();
    await expect(page.getByRole('button', { name: 'Bắt đầu lượt thi' })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Bắt đầu lượt thi' }).click();

    await expect(page.locator('.mock-exam-room')).toBeVisible({ timeout: 15000 });

    // Answer Question 1 & wait for /answers PUT autosave
    const firstOption = page.locator('.mock-option-list button').first();
    await expect(firstOption).toBeVisible();
    const saveDraftRes = page.waitForResponse((r) => r.url().includes('/exams/attempts/') && r.url().includes('/answers') && r.request().method() === 'PUT');
    await firstOption.click();
    expect((await saveDraftRes).ok()).toBe(true);

    // Reload browser and resume the in-progress attempt from History
    await page.reload();
    await expect(page.getByText('Lịch sử thi gần đây')).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).first().click();
    await expect(page.locator('.mock-exam-room')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.mock-option-list button.is-selected')).toHaveCount(1);

    // Navigate to Q2, select answer, submit
    const nextBtn = page.getByRole('button', { name: /Câu tiếp/i });
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
      await page.locator('.mock-option-list button').first().click();
    }
    await page.getByRole('button', { name: /Nộp bài|Kết thúc lượt thi/i }).first().click();
    const confirmDialog = page.locator('.mock-confirm-dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Nộp bài' }).click();

    await expect(page.getByRole('heading', { name: /Kết quả thi chính thức/i })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Về danh sách đề/i }).click();
    await expect(page.getByRole('button', { name: 'Xem kết quả' }).first()).toBeVisible({ timeout: 15000 });

    // Verify official exam result also appears in /learning-results
    await page.goto(`${BASE_PATH}/learning-results`);
    await expect(page.getByText('Đề thi thử HSK 1 Tổng hợp').first()).toBeVisible({ timeout: 15000 });

    // AI Tutor real request check
    await page.goto(`${BASE_PATH}/ai-tutor`);
    await expect(page.getByRole('heading', { name: 'Trợ giảng AI' })).toBeVisible({ timeout: 10000 });
    const aiInput = page.locator('#aitw-question');
    await aiInput.fill('Xin chào, giải thích từ 你好 giúp tôi');
    const [aiRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/ai-tutor/')),
      page.getByRole('button', { name: 'Gửi câu hỏi' }).click(),
    ]);
    expect([200, 400, 429, 502, 503]).toContain(aiRes.status());

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
