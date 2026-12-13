import { expect, test, type Page } from '@playwright/test';
import { testCredentials } from './config/test-credentials.config';
import { verifyTestDatabaseOrThrow } from './helpers/e2e-database-guard';

async function login(page: Page, credentials = testCredentials.student): Promise<string> {
  await page.goto('/ZhongWenHub/login');
  await page.fill('#login-email', credentials.email);
  await page.fill('#login-password', credentials.password());
  const loginResponsePromise = page.waitForResponse((response) => response.url().includes('/auth/login') && response.status() === 200);
  await Promise.all([
    loginResponsePromise,
    page.locator('button[type="submit"]').click(),
  ]);
  const loginResponse = await loginResponsePromise;
  await page.waitForURL((url) => !url.pathname.endsWith('/login'));
  const loginBody = await loginResponse.json() as { accessToken?: string; data?: { accessToken?: string } };
  const accessToken = loginBody.accessToken ?? loginBody.data?.accessToken;
  expect(accessToken).toBeTruthy();
  return accessToken!;
}

test('P06 AI exercise generation, grading persistence and duplicate submission are student-owned', async ({ page, request }) => {
  test.setTimeout(120_000);
  const environment = await verifyTestDatabaseOrThrow(request);
  expect(environment.databaseName).toMatch(/^ZhongWenHub_MigrationVerify_[0-9a-f]{32}$/i);

  // Route only this feature through the deterministic, zero-cost provider in the
  // isolated Testing database. Preserve and restore the existing provider config.
  const adminContext = await page.context().browser()!.newContext({
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
  });
  const adminPage = await adminContext.newPage();
  const adminToken = await login(adminPage, testCredentials.admin);
  console.log('[P06 exercise] admin UI login completed');
  const configUrl = '/api/v1/admin/operations/ai-config';
  const originalResponse = await request.get(configUrl, { headers: { Authorization: `Bearer ${adminToken}` } });
  console.log(`[P06 exercise] admin config GET status=${originalResponse.status()}`);
  expect(originalResponse.status()).toBe(200);
  const original = await originalResponse.json() as {
    provider: string; baseUrl: string; model: string; providers: Array<Record<string, unknown>>;
    featureRouting: Record<string, string>;
  };
  const setConfig = async (config: typeof original & { providers: Array<Record<string, unknown>> }) => {
    const response = await request.put(configUrl, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: config,
      timeout: 15_000,
    });
    expect(response.status(), await response.text()).toBe(200);
  };
  const mockProfileId = 'p06-e2e-mock';
  const preservedProfiles = original.providers.map((profile) => ({
    ...profile,
    apiKey: undefined, // backend safely reuses the encrypted key by matching profile id + endpoint
  }));
  let mockRouteInstalled = false;
  try {
    await setConfig({
      ...original,
      featureRouting: { ...original.featureRouting, AI_EXERCISE_GEN: mockProfileId },
      providers: [...preservedProfiles, {
        id: mockProfileId, name: 'P06 deterministic E2E', provider: 'Mock',
        baseUrl: 'https://example.com', model: 'mock-hsk-tutor-v1', apiKey: '',
        protocol: 'OpenAI-Compatible', serviceType: 'LLM', isEnabled: true,
        timeoutSeconds: 10, dailyLimit: 0,
      }],
    });
    mockRouteInstalled = true;
    console.log('[P06 exercise] Mock route installed');
    await adminPage.close();
    const accessToken = await login(page);

    await page.goto('/ZhongWenHub/ai-exercises');
    await expect(page.getByRole('heading', { name: /Luyện Tập Thích Ứng & Phân Tích Lỗi Sai AI/ })).toBeVisible();
    await page.getByRole('button', { name: 'Tạo bài tập tự chọn' }).click();
    await page.locator('#ai-ex-hsk').selectOption('1');
    await page.locator('#ai-ex-source').selectOption('VOCABULARY');
    await page.locator('#ai-ex-type').selectOption('multiple-choice');
    await page.locator('#ai-ex-count').selectOption('1');

    const generation = page.waitForResponse((response) => response.url().includes('/ai/exercises/generate') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tạo bài tập AI' }).click();
    const generationResponse = await generation;
    expect(generationResponse.status()).toBe(200);
    const generated = await generationResponse.json() as Array<{ id: string; hskLevel: number; options: string[]; correctIndex?: number | null; correctAnswer?: string | null }>;
    expect(generated).toHaveLength(1);
    expect(generated[0].hskLevel).toBe(1);
    expect(generated[0].options.length).toBeGreaterThan(1);
    expect(generated[0].correctIndex ?? null).toBeNull();
    expect(generated[0].correctAnswer ?? null).toBeNull();
    console.log(`[P06 exercise] isolatedDb=${environment.databaseName} provider=Mock`);
    // Newly generated exercises are prepended ahead of previous attempts with
    // identical deterministic Mock content.
    const submitButton = page.getByRole('button', { name: 'Kiểm tra đáp án' }).first();
    await expect(submitButton).toBeVisible();
    // Mock provider's deterministic response has correctIndex=0; select through the UI.
    await page.getByRole('button', { name: `A. ${generated[0].options[0]}` }).first().click();

    const submit = page.waitForResponse((response) => response.url().includes(`/ai/exercises/${generated[0].id}/attempts`) && response.request().method() === 'POST');
    await submitButton.click();
    const submitResponse = await submit;
    expect(submitResponse.status()).toBe(200);
    const result = await submitResponse.json() as { attemptId: string; aiExerciseId: string; isCorrect: boolean; correctIndex: number | null; explanationVi: string };
    expect(result.aiExerciseId).toBe(generated[0].id);
    expect(result.isCorrect).toBe(true);
    expect(result.attemptId).toBeTruthy();
    expect(result.explanationVi).toBeTruthy();
    await expect(page.getByText(/Chính xác|Đáp án đúng/)).toBeVisible();

    const repeat = await page.request.post(`/api/v1/ai/exercises/${generated[0].id}/attempts`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { selectedIndex: 0 },
    });
    expect(repeat.status()).toBe(200);
    const repeatedResult = await repeat.json() as { attemptId: string; isCorrect: boolean };
    expect(repeatedResult.attemptId).toBe(result.attemptId);
    expect(repeatedResult.isCorrect).toBe(result.isCorrect);

    await page.reload();
    const listed = await page.request.get('/api/v1/ai/exercises?hskLevel=1', { headers: { Authorization: `Bearer ${accessToken}` } });
    expect(listed.status()).toBe(200);
    const saved = await listed.json() as Array<{ id: string; correctIndex?: number | null; correctAnswer?: string | null }>;
    expect(saved).toEqual(expect.arrayContaining([expect.objectContaining({
      id: generated[0].id,
      correctIndex: 0,
      correctAnswer: generated[0].options[0],
    })]));

    // A different authenticated student must neither discover nor submit this
    // student's generated exercise. This exercises the ownership filter through
    // the real API using a separate browser authentication context.
    const otherStudentContext = await page.context().browser()!.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:5173',
    });
    try {
      const otherStudentPage = await otherStudentContext.newPage();
      const otherStudentToken = await login(otherStudentPage, testCredentials.studentB);
      const otherStudentExercises = await otherStudentPage.request.get('/api/v1/ai/exercises?hskLevel=1', {
        headers: { Authorization: `Bearer ${otherStudentToken}` },
      });
      expect(otherStudentExercises.status()).toBe(200);
      const otherStudentItems = await otherStudentExercises.json() as Array<{ id: string }>;
      expect(otherStudentItems.some((item) => item.id === generated[0].id)).toBe(false);
      const crossUserAttempt = await otherStudentPage.request.post(`/api/v1/ai/exercises/${generated[0].id}/attempts`, {
        headers: { Authorization: `Bearer ${otherStudentToken}` },
        data: { selectedIndex: 0 },
      });
      expect(crossUserAttempt.status()).toBe(404);
    } finally {
      await otherStudentContext.close();
    }
    console.log(`[P06 exercise] exercise=${generated[0].id} attempt=${result.attemptId} correct=${result.isCorrect} repeatedAttemptId=${repeatedResult.attemptId}`);
  } finally {
    if (mockRouteInstalled) {
      await setConfig(original);
    }
    await adminContext.close();
  }
});
