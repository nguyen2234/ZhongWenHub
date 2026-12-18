import { expect, test, type Page, type Route } from '@playwright/test';

const scenarios = [
  { code: 'daily-greeting', minHskLevel: 1, titleVi: 'Chào hỏi & làm quen', titleZh: '日常问候', descriptionVi: 'Giới thiệu bản thân trong cuộc gặp đầu tiên.' },
  { code: 'cafe-order', minHskLevel: 1, titleVi: 'Gọi đồ uống & gọi món', titleZh: '点餐喝茶', descriptionVi: 'Gọi món và trao đổi tại quán.' },
];

function makeSession(id: string, title: string, text: string, status = 'ACTIVE') {
  return {
    id, hskLevel: 2, scenarioCode: 'daily-greeting', scenarioTitle: title, status,
    showPinyin: true, showVietnamese: true, messageCount: 2, startedAt: '2026-11-30T10:00:00Z',
    pronunciationEvaluationSupported: false, speechCapabilityNote: 'Text and speech recognition only.',
    messages: [
      { id: `${id}-assistant`, role: 'assistant', contentZh: text, pinyin: 'Nǐ hǎo.', contentVi: `Nội dung của ${title}`, suggestedReplies: ['你好。'], createdAt: '2026-11-30T10:00:00Z' },
    ],
  };
}

async function installFixtures(page: Page, options: { failMessageOnce?: boolean } = {}) {
  const sessions = new Map([
    ['session-old', makeSession('session-old', 'Phiên cũ', '旧的对话内容')],
    ['session-new', makeSession('session-new', 'Phiên gần đây', '新的对话内容')],
  ]);
  const counts = { chat: 0, messages: 0, bySession: new Map<string, number>() };
  let failNextChat = true;
  let failNextMessage = options.failMessageOnce ?? false;

  await page.route('**/api/v1/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (path.endsWith('/auth/refresh')) {
      return json({ accessToken: 'fixture-student-token', expiresIn: 900, user: { id: 'student-fixture', email: 'student@example.test', displayName: 'Học viên thử nghiệm', roles: ['STUDENT'], currentHskLevel: 2 } });
    }
    if (path.endsWith('/ai-tutor/chat') && method === 'POST') {
      counts.chat++;
      if (failNextChat) {
        failNextChat = false;
        return json({ title: 'AI tạm lỗi', status: 429, detail: 'Thử lại sau nhé' }, 429);
      }
      return json({ type: 'structured', summary: 'Giải thích từ API thử nghiệm', blocks: [{ type: 'explanation', title: 'Ngữ pháp', content: '<img src=x onerror=alert(1)> 使用 **想** 表达意愿。' }], suggestedActions: ['Cho thêm ví dụ'] });
    }
    if (path.endsWith('/ai/conversations/scenarios')) return json(scenarios);
    if (path.endsWith('/ai/conversations') && method === 'GET') return json([...sessions.values()].map((item) => ({ ...item, messages: [] })));
    if (path.endsWith('/ai/conversations/start') && method === 'POST') {
      const body = await route.request().postDataJSON();
      const created = { ...makeSession('session-created', scenarios.find((item) => item.code === body.scenarioCode)?.titleVi ?? 'Phiên mới', '你好，很高兴认识你。') };
      sessions.set(created.id, created);
      return json(created);
    }
    const detailMatch = path.match(/\/ai\/conversations\/([^/]+)$/);
    if (detailMatch && method === 'GET') return json(sessions.get(detailMatch[1]) ?? { title: 'missing', status: 404 }, sessions.has(detailMatch[1]) ? 200 : 404);
    const messageMatch = path.match(/\/ai\/conversations\/([^/]+)\/messages$/);
    if (messageMatch && method === 'POST') {
      counts.messages++;
      const id = messageMatch[1];
      counts.bySession.set(id, (counts.bySession.get(id) ?? 0) + 1);
      if (failNextMessage) {
        failNextMessage = false;
        return json({ title: 'AI lỗi', status: 503, detail: 'Không thể tạo câu trả lời' }, 503);
      }
      const body = await route.request().postDataJSON();
      const current = sessions.get(id)!;
      const updated = {
        ...current,
        messageCount: current.messageCount + 2,
        messages: [
          ...current.messages,
          { id: `${id}-user-${counts.messages}`, role: 'user', contentZh: body.message, suggestedReplies: [], createdAt: '2026-11-30T10:01:00Z' },
          { id: `${id}-reply-${counts.messages}`, role: 'assistant', contentZh: '我也很高兴认识你。', pinyin: 'Wǒ yě hěn gāoxìng rènshi nǐ.', contentVi: 'Mình cũng rất vui được gặp bạn.', suggestedReplies: ['谢谢！'], createdAt: '2026-11-30T10:01:01Z' },
        ],
      };
      sessions.set(id, updated);
      return json(updated);
    }
    if (path.endsWith('/preferences') && method === 'PUT') {
      const id = path.split('/')[path.split('/').length - 2];
      const body = await route.request().postDataJSON();
      const updated = { ...sessions.get(id)!, ...body };
      sessions.set(id, updated);
      return json(updated);
    }
    if (path.endsWith('/end') && method === 'POST') {
      const id = path.split('/')[path.split('/').length - 2];
      const updated = { ...sessions.get(id)!, status: 'COMPLETED' };
      sessions.set(id, updated);
      return json(updated);
    }
    return json({});
  });

  await page.goto('/ZhongWenHub/ai-tutor');
  await expect(page.getByRole('heading', { name: 'Hỏi trợ giảng' })).toBeVisible();
  return { counts };
}

test('chat uses backend responses, prevents duplicate submit, preserves retry and clears only on a new transient session', async ({ page }) => {
  const { counts } = await installFixtures(page);
  const input = page.getByLabel('Câu hỏi cho trợ giảng');
  await input.fill('Giải thích cấu trúc 想');
  const send = page.getByRole('button', { name: 'Gửi câu hỏi' });
  await send.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByRole('alert')).toContainText('429');
  expect(counts.chat).toBe(1);
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByText('Giải thích từ API thử nghiệm')).toBeVisible();
  expect(counts.chat).toBe(2);
  expect(await page.locator('.aitw-message img').count()).toBe(0);
  await expect(page.locator('.aitw-message.is-assistant')).toContainText('<img src=x onerror=alert(1)>');
  await page.screenshot({ path: `/tmp/s08-${test.info().project.name}-ask.png`, fullPage: true });
  await page.getByRole('button', { name: 'Phiên mới' }).click();
  await expect(page.getByText('Bạn đang học phần nào?')).toBeVisible();
  await expect(page.getByText('Giải thích từ API thử nghiệm')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if ((page.viewportSize()?.width ?? 1440) <= 680) {
    const sendBottom = await page.getByRole('button', { name: 'Gửi câu hỏi' }).evaluate((button) => button.getBoundingClientRect().bottom);
    expect(sendBottom).toBeLessThanOrEqual((page.viewportSize()?.height ?? 844) - 58);
  }
});

test('saved dialogue sessions switch without mixing messages and double-submit sends one request', async ({ page }) => {
  const { counts } = await installFixtures(page);
  await page.getByRole('tab', { name: 'Luyện nói' }).click();
  await expect(page.getByRole('heading', { name: 'Bắt đầu tình huống' })).toBeVisible();
  await expect(page.locator('#aitw-scenario')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo phiên mới' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Phiên cũ/ })).toBeVisible();
  await page.getByRole('button', { name: /Phiên cũ/ }).click();
  await expect(page.getByText('旧的对话内容')).toBeVisible();
  await page.getByRole('button', { name: /Phiên gần đây/ }).click();
  await expect(page.getByText('新的对话内容')).toBeVisible();
  await expect(page.getByText('旧的对话内容')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hoặc nhập bằng chữ' }).click();
  const input = page.getByLabel('Câu trả lời của bạn');
  await input.fill('我叫小明。');
  const send = page.getByRole('button', { name: 'Gửi câu trả lời' });
  await send.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByText('我也很高兴认识你。')).toBeVisible();
  expect(counts.messages).toBe(1);
  expect(counts.bySession.get('session-new')).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if ((page.viewportSize()?.width ?? 1440) <= 680) {
    const sendBottom = await page.getByRole('button', { name: 'Gửi câu trả lời' }).evaluate((button) => button.getBoundingClientRect().bottom);
    expect(sendBottom).toBeLessThanOrEqual((page.viewportSize()?.height ?? 844) - 58);
  }
  await page.screenshot({ path: `/tmp/s08-${test.info().project.name}-practice.png`, fullPage: true });
});

test('conversation transient network failure reloads session before offering retry', async ({ page }) => {
  const { counts } = await installFixtures(page, { failMessageOnce: true });
  await page.getByRole('tab', { name: 'Luyện nói' }).click();
  await page.getByRole('button', { name: /Phiên gần đây/ }).click();
  await expect(page.getByText('新的对话内容')).toBeVisible();
  await page.getByRole('button', { name: 'Hoặc nhập bằng chữ' }).click();
  await page.getByLabel('Câu trả lời của bạn').fill('你好');
  await page.getByRole('button', { name: 'Gửi câu trả lời' }).click();
  await expect(page.getByRole('alert')).toContainText('Chưa nhận được phản hồi');
  await page.getByRole('button', { name: 'Thử gửi lại' }).click();
  await expect(page.getByText('我也很高兴认识你。')).toBeVisible();
  expect(counts.messages).toBe(2);
});
