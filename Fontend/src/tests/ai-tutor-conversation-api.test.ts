import { afterEach, describe, expect, test } from 'bun:test';
import { aiLearningEngineService, type AiConversationSession } from '../features/ai/services/ai-learning-engine.service';
import { speakingService } from '../features/ai/services/speaking.service';
import { AITutorService } from '../features/ai-tutor/services/AITutorService';
import { authTokenService } from '../core/api/client/auth-token.service';

const originalFetch = globalThis.fetch;
const session: AiConversationSession = {
  id: 'session-1', hskLevel: 2, scenarioCode: 'cafe-order', scenarioTitle: 'Gọi món', status: 'ACTIVE',
  showPinyin: true, showVietnamese: true, messageCount: 1, startedAt: '2026-11-30T10:00:00Z',
  pronunciationEvaluationSupported: false, speechCapabilityNote: 'Chỉ hỗ trợ hội thoại văn bản và nhận diện lời nói.',
  messages: [{ id: 'm-1', role: 'assistant', contentZh: '你想喝什么？', pinyin: 'Nǐ xiǎng hē shénme?', contentVi: 'Bạn muốn uống gì?', suggestedReplies: ['我想喝茶。'], createdAt: '2026-11-30T10:00:00Z' }],
};
const jsonHeaders = { 'Content-Type': 'application/json' };

afterEach(() => {
  globalThis.fetch = originalFetch;
  authTokenService.clearTokens();
});

describe('AI Tutor real API contracts', () => {
  test('maps chat mode, contextual lesson data and prior turns into POST /ai-tutor/chat', async () => {
    authTokenService.setSession({ accessToken: 'student-session-token' });
    let capturedUrl = '';
    let capturedBody: Record<string, unknown> = {};
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ type: 'structured', summary: 'Giải thích', blocks: [
        { type: 'explanation', content: '这是中文。' },
      ], suggestedActions: ['Cho thêm ví dụ'] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    const response = await AITutorService.sendChatMessage({
      conversationId: 'transient-1', message: 'Giải thích câu này', mode: 'EXPLAIN',
      context: { source: 'lesson', hskLevel: 2, lessonId: 'lesson-2', lessonTitle: 'Bài 2' },
      history: [{ role: 'user', content: 'Câu trước' }],
    });
    expect(capturedUrl).toEndWith('/api/v1/ai-tutor/chat');
    expect(capturedBody).toMatchObject({
      conversationId: 'transient-1', message: 'Giải thích câu này', mode: 'EXPLAIN',
      context: { source: 'lesson', hskLevel: 2, lessonId: 'lesson-2' }, history: [{ role: 'user', content: 'Câu trước' }],
    });
    expect(response.blocks[0]?.type).toBe('explanation');
  });

  test('maps persistent conversation list, selected session detail, and session creation from API responses', async () => {
    authTokenService.setSession({ accessToken: 'student-session-token' });
    const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
      calls.push({ url, method, body });
      if (url.endsWith('/ai/conversations')) return new Response(JSON.stringify([{ ...session, messages: [] }]), { status: 200, headers: jsonHeaders });
      if (url.endsWith('/ai/conversations/session-1')) return new Response(JSON.stringify(session), { status: 200, headers: jsonHeaders });
      if (url.endsWith('/ai/conversations/start')) return new Response(JSON.stringify(session), { status: 200, headers: jsonHeaders });
      return new Response('{}', { status: 200, headers: jsonHeaders });
    }) as typeof fetch;

    const [history, detail, created] = await Promise.all([
      aiLearningEngineService.listConversations(),
      aiLearningEngineService.getConversation('session-1'),
      aiLearningEngineService.startConversation({ hskLevel: 2, scenarioCode: 'cafe-order', showPinyin: true, showVietnamese: true }),
    ]);
    expect(history[0]?.messages).toEqual([]);
    expect(detail.messages[0]?.contentZh).toBe('你想喝什么？');
    expect(created.id).toBe('session-1');
    expect(calls.some((call) => call.url.endsWith('/ai/conversations/session-1') && call.method === 'GET')).toBe(true);
    expect(calls.some((call) => call.url.endsWith('/ai/conversations/start') && call.method === 'POST' &&
      JSON.stringify(call.body) === JSON.stringify({ hskLevel: 2, scenarioCode: 'cafe-order', showPinyin: true, showVietnamese: true }))).toBe(true);
  });

  test('writes text, preference and end-state updates to the selected server session; reports API errors', async () => {
    authTokenService.setSession({ accessToken: 'student-session-token' });
    const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
    let shouldFail = false;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined;
      calls.push({ url, method, body });
      if (shouldFail) return new Response(JSON.stringify({ title: 'Rate limited', status: 429, detail: 'Too many requests' }), { status: 429, headers: { 'Content-Type': 'application/problem+json' } });
      if (url.endsWith('/messages')) return new Response(JSON.stringify({ ...session, messageCount: 3 }), { status: 200, headers: jsonHeaders });
      if (url.endsWith('/preferences')) return new Response(JSON.stringify({ ...session, showPinyin: false }), { status: 200, headers: jsonHeaders });
      if (url.endsWith('/end')) return new Response(JSON.stringify({ ...session, status: 'COMPLETED' }), { status: 200, headers: jsonHeaders });
      return new Response(JSON.stringify({ title: 'Rate limited', status: 429, detail: 'Too many requests' }), { status: 429, headers: { 'Content-Type': 'application/problem+json' } });
    }) as typeof fetch;

    const sent = await aiLearningEngineService.sendConversationMessage('session-1', { message: '我想喝茶。' });
    const prefs = await aiLearningEngineService.updateConversationPreferences('session-1', { showPinyin: false, showVietnamese: true });
    const ended = await aiLearningEngineService.endConversation('session-1');
    expect(sent.messageCount).toBe(3);
    expect(prefs.showPinyin).toBe(false);
    expect(ended.status).toBe('COMPLETED');
    expect(calls.map((call) => call.method)).toEqual(['POST', 'PUT', 'POST']);

    let failure: unknown;
    shouldFail = true;
    try { await aiLearningEngineService.sendConversationMessage('session-1', { message: '再见' }); } catch (cause) { failure = cause; }
    expect(failure).toBeDefined();
    expect((failure as { status?: number }).status).toBe(429);
  });

  test('uploads conversation audio through the trusted client with in-memory authorization', async () => {
    authTokenService.setSession({ accessToken: 'memory-only-token' });
    let capturedUrl = '';
    let authorization = '';
    let contentType: string | null = null;
    let multipart = false;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      authorization = headers.get('Authorization') || '';
      contentType = headers.get('Content-Type');
      multipart = init?.body instanceof FormData;
      return new Response(JSON.stringify(session), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    await speakingService.sendConversationAudioMessage('session-1', new Blob(['voice'], { type: 'audio/webm' }), true);
    expect(capturedUrl).toEndWith('/api/v1/ai/conversations/session-1/messages/audio');
    expect(authorization).toBe('Bearer memory-only-token');
    expect(contentType).toBeNull();
    expect(multipart).toBe(true);
  });

  test('submits speaking practice FormData through httpClient without overriding the multipart boundary', async () => {
    authTokenService.setSession({ accessToken: 'speaking-memory-token' });
    let capturedUrl = '';
    let authorization = '';
    let contentType: string | null = null;
    let capturedForm: FormData | null = null;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      authorization = headers.get('Authorization') || '';
      contentType = headers.get('Content-Type');
      capturedForm = init?.body instanceof FormData ? init.body : null;
      return new Response(JSON.stringify({ attemptId: 'attempt-1', practiceType: 'WORD', hskLevel: 1, targetTextZh: '你好', recognizedTranscriptZh: '你好', transcriptAccuracyPercent: 100, overallPronunciationScore: 90, assessmentMethod: 'speech', hasAcousticToneData: false, toneAssessmentNote: '', evaluationFeedbackVi: 'Tốt', wordBreakdown: [], sttProvider: 'test', isSttAvailable: true, attemptedAt: '2026-12-02T10:00:00Z' }), { status: 200, headers: jsonHeaders });
    }) as typeof fetch;

    const formData = new FormData();
    formData.append('targetTextZh', '你好');
    formData.append('audio', new Blob(['speech-bytes'], { type: 'audio/webm' }), 'practice.webm');
    const result = await speakingService.submitSpeakingPracticeFormData(formData);

    expect(capturedUrl).toEndWith('/api/v1/ai/speaking/submit');
    expect(authorization).toBe('Bearer speaking-memory-token');
    expect(contentType).toBeNull();
    expect(capturedForm?.get('targetTextZh')).toBe('你好');
    expect((capturedForm?.get('audio') as File)?.name).toBe('practice.webm');
    expect(result.attemptId).toBe('attempt-1');
  });
});
