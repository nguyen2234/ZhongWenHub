import { test, expect } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';
import { apiBaseUrl, apiUrl } from './helpers/api-url';

const BASE = '/ZhongWenHub';

async function login(page: import('@playwright/test').Page, credential = testCredentials.teacher) {
  await page.goto(`${BASE}/login`);
  await page.locator('input[name="usernameOrEmail"], input[type="email"], input[type="text"]').first().fill(credential.email);
  await page.locator('input[type="password"]').fill(credential.password());
  const response = page.waitForResponse((r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  const loginResponse = await response;
  expect(loginResponse.ok(), `login rejected: ${await loginResponse.text()}`).toBeTruthy();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 });
  const body = await loginResponse.json() as { accessToken?: string; AccessToken?: string };
  const token = body.accessToken || body.AccessToken || '';
  expect(token, 'authenticated login must return an access token').not.toBe('');
  return token;
}

test.describe('P05 real Teacher workflows (disposable Testing database)', () => {
  test.describe.configure({ mode: 'serial' });

  test('preflight confirms isolated Testing database', async ({ request }) => {
    expect((await verifyTestDatabaseOrThrow(request)).isTestDatabase).toBe(true);
  });

  test('Teacher creates and reloads a lesson draft', async ({ page }) => {
    await login(page);
    await page.goto(`${BASE}/management/teacher/lessons`);
    await page.getByRole('button', { name: /Soạn bài thủ công/i }).click();
    const title = `P05 QA lesson ${Date.now()}`;
    await page.locator('#lesson-title-input').fill(title);
    await page.locator('#lesson-topic-input').fill('P05 runtime persistence');
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(page.getByText('Đã lưu bản nháp bài giảng.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Kho bài giảng/i }).click();
    await expect(page.getByRole('cell', { name: title })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('cell', { name: title })).toBeVisible();
  });

  test('Teacher creates and reloads an assignment draft', async ({ page }) => {
    await login(page);
    await page.goto(`${BASE}/management/teacher/assignments`);
    await page.getByRole('button', { name: 'Tạo bài tập', exact: true }).click();
    const title = `P05 QA assignment ${Date.now()}`;
    const titleInput = page.getByRole('dialog').getByPlaceholder('VD: Ôn luyện từ vựng HSK 3 - Bài 1 đến 5');
    await expect(titleInput).toBeVisible();
    await page.getByRole('dialog').locator('select').first().selectOption('level-hsk-1');
    await titleInput.fill(title);
    await expect(titleInput).toHaveValue(title);
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15000 });
    await expect(page.getByRole('table').getByText(title, { exact: true })).toBeVisible({ timeout: 15000 });
    await page.reload();
    await expect(page.getByRole('table').getByText(title, { exact: true })).toBeVisible({ timeout: 15000 });
  });

  test('Content Manager prepares an existing HSK1 question through the review API', async ({ page }) => {
    const contentManagerToken = await login(page, testCredentials.contentManager);
    const catalogResponse = await page.request.get(apiUrl('/question-bank?hskLevel=1&type=fill-blank&status=PUBLISHED&pageSize=100'), {
      headers: { Authorization: `Bearer ${contentManagerToken}` },
    });
    expect(catalogResponse.ok(), await catalogResponse.text()).toBe(true);
    const catalog = await catalogResponse.json() as { items?: Array<{ id: string; title: string; reviewStatus: string; correctAnswer?: string }> };
    const question = (catalog.items ?? []).find((item) => item.title === 'Điền từ hỏi tên');
    expect(question, 'isolated DB must provide the seeded HSK1 precondition question').toBeTruthy();
    expect(question!.correctAnswer, 'question bank must expose its authored free-text answer to teacher assignment tooling').toBe('什么');
    if (question!.reviewStatus.toUpperCase() !== 'APPROVED') {
      const reviewResponse = await page.request.post(apiUrl(`/question-bank/${question!.id}/review`), {
        headers: { Authorization: `Bearer ${contentManagerToken}` },
        data: { decision: 'APPROVED', reviewNotes: 'P05 QA precondition on disposable database; existing seeded lesson question.', publishImmediately: false },
      });
      expect(reviewResponse.ok(), await reviewResponse.text()).toBe(true);
    }
  });

  test('P05 continuous published assignment, submission, grading and student result workflow', async ({ page, browser }) => {
    test.setTimeout(120000);
    const teacherToken = await login(page);
    const browserErrors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') browserErrors.push(message.text()); });
    page.on('pageerror', (error) => browserErrors.push(error.message));
    page.on('response', (response) => {
      if (response.url().includes('/teacher/assignments') && response.request().method() === 'POST') {
        browserErrors.push(`assignment POST ${response.status()} ${response.url()}`);
      }
    });
    // Use the same isolated Vite origin as the authenticated UI session. The
    // shared API on port 5000 must never receive this disposable bearer token.
    const api = apiBaseUrl();

    // Select a genuine previously UI-enrolled class as a precondition. All P05
    // lesson/class/assignment/submission/grade mutations below use the browser UI.
    const classesResponse = await page.request.get(`${api}/teacher/classes?page=1&pageSize=100`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    expect(classesResponse.ok(), await classesResponse.text()).toBe(true);
    const classesBody = await classesResponse.json() as { items?: Array<{ id: string; name: string; code: string }> };
    const classes = classesBody.items ?? [];
    let targetClass: { id: string; name: string; code: string } | undefined;
    for (const cls of classes) {
      const membersResponse = await page.request.get(`${api}/teacher/classes/${cls.id}/members`, {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      if (!membersResponse.ok()) continue;
      const members = await membersResponse.json() as Array<{ email?: string; studentEmail?: string; status?: string }>;
      if (members.some((member) => (member.email ?? member.studentEmail ?? '').toLowerCase() === testCredentials.student.email.toLowerCase() && (!member.status || member.status === 'ACTIVE'))) {
        targetClass = cls;
        break;
      }
    }
    expect(targetClass, 'an active, UI-enrolled test Student class is required').toBeTruthy();

    // Associate the class with an existing published P02 system curriculum via
    // its supported class curriculum UI; this does not create a second content store.
    await page.goto(`${BASE}/management/teacher/classes/${targetClass!.id}`);
    await page.getByRole('tab', { name: /Bài Giảng/i }).click();
    const systemCurriculum = page.locator('input[name="class-curriculum"][value^="system:"]').first();
    await expect(systemCurriculum, 'published system curriculum must be available').toBeVisible({ timeout: 10000 });
    await systemCurriculum.check();
    await page.getByRole('button', { name: 'Gán giáo trình' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu snapshot giáo trình' })).toBeVisible();
    await page.reload();
    await page.getByRole('tab', { name: /Bài Giảng/i }).click();
    await expect(page.locator('input[name="class-curriculum"][value^="system:"]:checked')).toHaveCount(1);

    // The existing teacher lesson repository supports manual draft/edit/preview
    // but intentionally states it is separate from the official P02 repository.
    // Reuse that draft as the workflow's teacher-authored lesson record.
    await page.goto(`${BASE}/management/teacher/lessons`);
    await page.getByRole('button', { name: /Soạn bài thủ công/i }).click();
    const lessonTitle = `P05 continuous lesson ${Date.now()}`;
    await page.locator('#lesson-title-input').fill(lessonTitle);
    await page.locator('#lesson-topic-input').fill('P05 curriculum linkage');
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(page.getByText('Đã lưu bản nháp bài giảng.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Xác nhận sẵn sàng/i }).click();
    await expect(page.getByText('Đã xác nhận bài giảng sẵn sàng.', { exact: true })).toBeVisible();

    // Create a draft, choose a real multiple-choice question and the enrolled
    // class, reload the draft, then publish using the Teacher UI.
    await page.goto(`${BASE}/management/teacher/assignments`);
    await page.getByRole('button', { name: 'Tạo bài tập', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const assignmentTitle = `P05 continuous assignment ${Date.now()}`;
    await dialog.getByPlaceholder('VD: Ôn luyện từ vựng HSK 3 - Bài 1 đến 5').fill(assignmentTitle);
    await dialog.locator('select').first().selectOption('level-hsk-1');
    await dialog.getByRole('button', { name: /Chọn câu hỏi \(0\)/i }).click();
    await dialog.getByRole('button', { name: 'Chọn câu hỏi', exact: true }).click();
    const picker = page.locator('.tp-picker-modal');
      await picker.getByLabel('Lọc dạng bài tập').selectOption('fill-blank');
    const seededQuestion = picker.locator('.tp-picker-item').filter({ hasText: 'Điền từ hỏi tên' });
    await expect(seededQuestion, 'isolated catalog must contain the approved HSK1 fill-blank question').toBeVisible({ timeout: 15000 });
    const questionChoice = seededQuestion.getByRole('button', { name: 'Chọn câu hỏi' });
    await questionChoice.click();
    await picker.getByRole('button', { name: /Thêm 1 câu vào bài tập/i }).click();
    await dialog.getByRole('button', { name: /Giao cho lớp \(0\)/i }).click();
    const classCard = dialog.locator('.tp-target-class-card').filter({ has: page.getByText(targetClass!.code, { exact: true }) });
    await expect(classCard).toBeVisible();
    await classCard.locator('input[type="checkbox"]').check();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);
    const dueDateValue = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`;
    await classCard.locator('input[type="date"]').fill(dueDateValue);
    await dialog.getByRole('button', { name: /D Cài đặt làm bài/i }).click();
    await dialog.locator('input[type="number"]').first().fill('1');
    await dialog.getByRole('button', { name: /E Xem trước & Phát hành/i }).click();
    await dialog.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(dialog, `dialog=${(await dialog.innerText()).slice(-1200)}; browser=${browserErrors.join(' | ')}`).toBeHidden({ timeout: 15000 });
    const assignmentRow = page.getByRole('row').filter({ hasText: assignmentTitle });
    await expect(assignmentRow).toBeVisible({ timeout: 15000 });
    await page.reload();
    const reloadRow = page.getByRole('row').filter({ hasText: assignmentTitle });
    await expect(reloadRow).toBeVisible({ timeout: 15000 });
    const editAction = reloadRow.getByRole('button', { name: /Chỉnh sửa bản nháp/i });
    if (await editAction.count()) await editAction.click();
    else {
      await reloadRow.locator('button').last().click();
      await page.getByRole('button', { name: /Chỉnh sửa bản nháp/i }).click();
    }
    const editDialog = page.getByRole('dialog');
    await expect(editDialog.getByRole('button', { name: /Chọn câu hỏi \(1\)/i })).toBeVisible();
    const publishResponse = page.waitForResponse((r) => r.url().includes('/teacher/assignments') && r.request().method() === 'POST' && r.url().includes('/publish'), { timeout: 20000 });
    const publishNow = editDialog.getByRole('button', { name: 'Phát hành ngay' });
    if (await publishNow.count()) {
      await publishNow.click();
      await expect(editDialog).toBeHidden({ timeout: 15000 });
    } else {
      await editDialog.getByRole('button', { name: /Xem trước & Phát hành/i }).click();
      await editDialog.getByRole('button', { name: 'Phát hành ngay' }).click();
    }
    const publishedResponse = await publishResponse;
    const assignmentId = publishedResponse.url().match(/assignments\/([^/]+)\/publish/)?.[1];
    expect(assignmentId, 'capture actual UI-published AssignmentId').toBeTruthy();

    const studentContext = await browser.newContext();
    const studentPage = await studentContext.newPage();
    try {
      const studentToken = await login(studentPage, testCredentials.student);
      const profileResponse = await studentPage.request.get(apiUrl('/auth/me'), {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect(profileResponse.ok(), await profileResponse.text()).toBe(true);
      const studentProfile = await profileResponse.json() as { roles?: string[] };
      expect(studentProfile.roles?.map((role) => role.toUpperCase()).sort(), 'the primary QA account must have only the Student role so the protected homework route can render')
        .toEqual(['STUDENT']);
      const studentAssignmentsResponse = await studentPage.request.get(apiUrl('/student/homework'), {
        headers: { Authorization: `Bearer ${studentToken}` },
      });
      expect(studentAssignmentsResponse.ok(), await studentAssignmentsResponse.text()).toBe(true);
      const studentAssignments = await studentAssignmentsResponse.json() as Array<{ id?: string; assignmentId?: string; title?: string }>;
      expect(studentAssignments.some((item) => (item.id ?? item.assignmentId) === assignmentId),
        `published assignment ${assignmentId} must be returned to the enrolled Student; API titles: ${studentAssignments.map((item) => item.title).join(' | ')}`)
        .toBe(true);
      // Keep the login access token in memory by navigating through the SPA.
      const studentHomeworkNav = studentPage.getByRole('button', { name: 'Bài tập được giao', exact: true });
      await expect(studentHomeworkNav).toBeVisible({ timeout: 10000 });
      const studentNavigationTrace: string[] = [];
      studentPage.on('framenavigated', (frame) => {
        if (frame === studentPage.mainFrame()) studentNavigationTrace.push(frame.url());
      });
      studentPage.on('response', (response) => {
        if (response.url().includes('/student/homework')) studentNavigationTrace.push(`API ${response.status()} ${response.url()}`);
      });
      await studentHomeworkNav.click();
      await expect.poll(() => new URL(studentPage.url()).pathname, {
        timeout: 20000,
        message: `Student sidebar navigation failed; trace=${studentNavigationTrace.join(' -> ')}; roles=${JSON.stringify(studentProfile.roles)}`,
      }).toBe('/ZhongWenHub/homework');
      await expect(studentPage.locator('.hw-page-heading h1')).toHaveText('Bài tập', { timeout: 15000 });
      const assignmentRow = studentPage.locator('.hw-assignment-row').filter({ hasText: assignmentTitle });
      await expect(assignmentRow, `Student homework page must render the published assignment ${assignmentTitle}; url=${studentPage.url()}; state=${await studentPage.locator('.hw-state').allInnerTexts().then((items) => items.join(' | '))}; headings=${await studentPage.locator('main h1').allInnerTexts().then((items) => items.join(' | '))}; trace=${studentNavigationTrace.join(' -> ')}`)
        .toBeVisible({ timeout: 15000 });
      const assignmentLink = assignmentRow.getByRole('link', { name: assignmentTitle, exact: true });
      // The student dashboard refreshes its assignment cards while the SPA
      // route changes. Keep the real anchor click but avoid waiting for the
      // transient card animation to report stability.
      await assignmentLink.click({ force: true, timeout: 10000 });
      await expect(studentPage.getByRole('heading', { name: assignmentTitle })).toBeVisible();
      await studentPage.getByRole('button', { name: /Bắt đầu làm bài/i }).click();
      await expect(studentPage.getByText(/Câu 1 \/ 1/)).toBeVisible({ timeout: 15000 });
      const answerInput = studentPage.getByPlaceholder('Nhập từ hoặc cụm từ thích hợp vào đây...');
      await expect(answerInput).toBeVisible();
      await answerInput.fill('什么');
      await studentPage.getByRole('button', { name: /Nộp bài/i }).click();
      await studentPage.getByRole('button', { name: 'Xác nhận nộp', exact: true }).click();
      await expect(studentPage.getByRole('heading', { name: 'Đã ghi nhận bài làm' })).toBeVisible({ timeout: 15000 });
      const resultUrl = studentPage.url();
      const submissionId = resultUrl.match(/\/result\/([^/?#]+)/)?.[1];
      expect(submissionId, 'capture actual UI-created SubmissionId').toBeTruthy();
      const duplicateSubmit = await studentPage.request.post(apiUrl(`/student/homework/submissions/${submissionId}/submit`), {
        headers: { Authorization: `Bearer ${studentToken}` },
        data: { answers: [], timeSpentSeconds: 1 },
      });
      expect(duplicateSubmit.ok(), `authenticated idempotent retry should return existing result (${duplicateSubmit.status()})`).toBe(true);
      const duplicateResult = await duplicateSubmit.json() as { submissionId?: string; SubmissionId?: string };
      expect(duplicateResult.submissionId || duplicateResult.SubmissionId).toBe(submissionId);
      const teacherBContext = await browser.newContext();
      try {
        const teacherBPage = await teacherBContext.newPage();
        const teacherBToken = await login(teacherBPage, testCredentials.teacherB);
        const teacherBHeaders = { Authorization: `Bearer ${teacherBToken}` };
        const foreignDetail = await teacherBPage.request.get(apiUrl(`/teacher/submissions/${submissionId}`), { headers: teacherBHeaders });
        expect([403, 404]).toContain(foreignDetail.status());
        const foreignGrade = await teacherBPage.request.post(apiUrl(`/teacher/submissions/${submissionId}/grade`), {
          headers: teacherBHeaders,
          data: { score: 0, feedback: 'Unauthorized P05 test' },
        });
        expect([403, 404]).toContain(foreignGrade.status());
      } finally {
        await teacherBContext.close({ timeout: 5000 }).catch(() => undefined);
      }
      const outsiderContext = await browser.newContext();
      try {
        const outsiderPage = await outsiderContext.newPage();
        const outsiderToken = await login(outsiderPage, testCredentials.studentB);
        const outsiderResult = await outsiderPage.request.get(apiUrl(`/student/homework/submissions/${submissionId}/result`), {
          headers: { Authorization: `Bearer ${outsiderToken}` },
        });
        expect([403, 404]).toContain(outsiderResult.status());
      } finally {
        await outsiderContext.close({ timeout: 5000 }).catch(() => undefined);
      }
      await studentPage.reload();
      await expect(studentPage.getByRole('heading', { name: 'Đã ghi nhận bài làm' })).toBeVisible();
      await expect(studentPage.getByText('P05 UI and SQL acceptance feedback')).toHaveCount(0);

      // Teacher reviews the actual submission, saves a draft grade, then publishes.
      await page.goto(`${BASE}/management/teacher/grading?submissionId=${submissionId}`);
      await expect(page.getByText(assignmentTitle, { exact: true }).first()).toBeVisible({ timeout: 15000 });
      await page.locator('textarea').last().fill('P05 UI and SQL acceptance feedback');
      await page.getByRole('button', { name: /Lưu nháp/i }).click();
      await expect(page.getByText('Đã lưu kết quả chấm nháp.', { exact: true })).toBeVisible();
      const unpublishedResultResponse = await studentPage.request.get(
        apiUrl(`/student/homework/submissions/${submissionId}/result`),
        { headers: { Authorization: `Bearer ${studentToken}` } },
      );
      expect(unpublishedResultResponse.ok(), await unpublishedResultResponse.text()).toBe(true);
      const unpublishedResult = await unpublishedResultResponse.json() as {
        score?: number; Score?: number; feedbackNote?: string | null; FeedbackNote?: string | null;
        isPassed?: boolean; IsPassed?: boolean;
      };
      expect(unpublishedResult.score ?? unpublishedResult.Score).toBe(0);
      expect(unpublishedResult.feedbackNote ?? unpublishedResult.FeedbackNote ?? null).toBeNull();
      expect(unpublishedResult.isPassed ?? unpublishedResult.IsPassed).toBe(false);
      await page.getByRole('button', { name: /Công bố & Trả bài/i }).click();
      await page.getByRole('button', { name: 'Công bố & trả bài', exact: true }).click();
      await expect(page.getByText('Đã công bố điểm và gửi thông báo cho học sinh.', { exact: true })).toBeVisible();
      const firstPublish = await page.request.post(apiUrl(`/teacher/submissions/${submissionId}/publish`), {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      expect(firstPublish.ok(), `repeat publish should be idempotent (${firstPublish.status()})`).toBe(true);
      const firstPublished = await firstPublish.json() as { publishedAt?: string; PublishedAt?: string; status?: string; Status?: string };
      const firstPublishedAt = firstPublished.publishedAt || firstPublished.PublishedAt;
      expect(firstPublishedAt).toBeTruthy();
      const secondPublish = await page.request.post(apiUrl(`/teacher/submissions/${submissionId}/publish`), {
        headers: { Authorization: `Bearer ${teacherToken}` },
      });
      expect(secondPublish.ok(), `second publish should remain idempotent (${secondPublish.status()})`).toBe(true);
      const secondPublished = await secondPublish.json() as { publishedAt?: string; PublishedAt?: string; status?: string; Status?: string };
      expect(secondPublished.publishedAt || secondPublished.PublishedAt).toBe(firstPublishedAt);
      expect(secondPublished.status || secondPublished.Status).toBe(firstPublished.status || firstPublished.Status);
      await studentPage.reload();
      if (new URL(studentPage.url()).pathname.endsWith('/login')) {
        // A full reload can cross the access-token refresh boundary. Re-authenticate
        // in this context before asserting the published result is visible.
        await login(studentPage, testCredentials.student);
        await studentPage.goto(resultUrl);
      }
      await expect(studentPage.getByText('P05 UI and SQL acceptance feedback')).toBeVisible({ timeout: 15000 });
      await expect(studentPage.getByText('ĐIỂM', { exact: true })).toBeVisible();
      const reloginContext = await browser.newContext();
      try {
        const reloginPage = await reloginContext.newPage();
        const reloginToken = await login(reloginPage, testCredentials.student);
        // Access tokens are intentionally memory-only. Keep the fresh login
        // session alive by navigating through the SPA instead of hard-loading
        // a deep link (which discards the in-memory token).
        const reloginHomeworkNav = reloginPage.getByRole('button', { name: 'Bài tập được giao', exact: true });
        await expect(reloginHomeworkNav).toBeVisible({ timeout: 10000 });
        const reloginAssignments = await reloginPage.request.get(apiUrl('/student/homework'), {
          headers: { Authorization: `Bearer ${reloginToken}` },
        });
        expect(reloginAssignments.ok(), await reloginAssignments.text()).toBe(true);
        const reloginAssignmentItems = await reloginAssignments.json() as Array<{ title?: string }>;
        expect(reloginAssignmentItems.some((item) => item.title === assignmentTitle),
          `fresh student session must receive published assignment: ${assignmentTitle}`).toBe(true);
        await reloginHomeworkNav.click();
        await expect.poll(() => new URL(reloginPage.url()).pathname, { timeout: 10000 })
          .toBe('/ZhongWenHub/homework');
        await expect(reloginPage.getByRole('heading', { name: 'Bài tập', exact: true })).toBeVisible();
        const resultRow = reloginPage.locator('.hw-assignment-row').filter({ hasText: assignmentTitle });
        await expect(resultRow).toBeVisible({ timeout: 15000 });
        // This list refreshes while a long-lived session is open; hovering a
        // distant row can race its refresh and detach the target. Activate the
        // result anchor directly after verifying the row and link are present.
        const resultLink = resultRow.getByRole('link', { name: /Xem kết quả/i });
        await expect(resultLink).toBeVisible({ timeout: 10000 });
        await resultLink.click({ force: true, timeout: 10000 });
        await expect(reloginPage.getByText('P05 UI and SQL acceptance feedback')).toBeVisible({ timeout: 15000 });

        // The two notifications must be generated for this actual assignment,
        // open the workspace through the UI, and persist their read state.
        const feedResponse = await reloginPage.request.get(apiUrl('/notifications?limit=100'), {
          headers: { Authorization: `Bearer ${reloginToken}` },
        });
        expect(feedResponse.ok()).toBe(true);
        const feed = await feedResponse.json() as { items: Array<{ id: string; title: string; message: string; linkUrl: string; isRead: boolean }> };
        const assignmentNotice = feed.items.find((item) => item.title === 'Bài tập mới được giao' && item.message.includes(assignmentTitle));
        const gradeNotice = feed.items.find((item) => item.title === 'Bài tập đã được chấm điểm' && item.message.includes(assignmentTitle));
        expect(assignmentNotice, 'published assignment notification').toBeTruthy();
        expect(gradeNotice, 'published grade notification').toBeTruthy();
        for (const notice of [assignmentNotice!, gradeNotice!]) {
          expect(notice.linkUrl).toBe('/homework');
          expect(notice.isRead).toBe(false);
          await reloginPage.getByRole('button', { name: 'Thông báo', exact: true }).click();
          const item = reloginPage.getByRole('button').filter({ hasText: notice.title }).filter({ hasText: assignmentTitle });
          await expect(item).toBeVisible();
          const marked = reloginPage.waitForResponse((response) =>
            response.url().includes(`/notifications/${notice.id}/read`) && response.request().method() === 'POST');
          await item.click();
          expect((await marked).ok()).toBe(true);
          await expect.poll(() => new URL(reloginPage.url()).pathname).toBe(`${BASE}/homework`);
        }
        const readFeed = await reloginPage.request.get(apiUrl('/notifications?limit=100'), {
          headers: { Authorization: `Bearer ${reloginToken}` },
        });
        expect(readFeed.ok()).toBe(true);
        const readItems = (await readFeed.json() as { items: Array<{ id: string; isRead: boolean; readAt?: string }> }).items;
        for (const notice of [assignmentNotice!, gradeNotice!]) {
          expect(readItems.find((item) => item.id === notice.id)?.isRead).toBe(true);
          expect(readItems.find((item) => item.id === notice.id)?.readAt).toBeTruthy();
        }
        const otherContext = await browser.newContext();
        try {
          const otherPage = await otherContext.newPage();
          const otherToken = await login(otherPage, testCredentials.studentB);
          const headers = { Authorization: `Bearer ${otherToken}` };
          const otherFeed = await otherPage.request.get(apiUrl('/notifications?limit=100'), { headers });
          expect(otherFeed.ok()).toBe(true);
          const otherItems = (await otherFeed.json() as { items: Array<{ id: string }> }).items;
          for (const notice of [assignmentNotice!, gradeNotice!]) {
            expect(otherItems.some((item) => item.id === notice.id)).toBe(false);
            const denied = await otherPage.request.post(apiUrl(`/notifications/${notice.id}/read`), { headers });
            expect(denied.status()).toBe(404);
          }
        } finally {
          await otherContext.close();
        }
      } finally {
        await reloginContext.close({ timeout: 5000 }).catch(() => undefined);
      }
    } finally {
      await studentContext.close({ timeout: 5000 }).catch(() => undefined);
    }
  });
});
