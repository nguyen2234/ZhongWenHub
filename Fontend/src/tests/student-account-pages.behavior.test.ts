import { afterEach, describe, expect, it } from 'bun:test';
import { authService } from '../features/auth/services/authService';
import { authTokenService } from '../core/api/client/auth-token.service';
import { studentLearningPreferencesService } from '../features/settings/services/student-learning-preferences.service';

const originalFetch = globalThis.fetch;
const state = (level = 4, minutes = 45) => ({
  studentId: 'student-1', selectedHskLevel: level, dailyGoal: { targetMinutes: minutes, targetXp: 50 },
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  authTokenService.clearTokens();
});

describe('Student account profile and learning preferences', () => {
  it('loads and updates the authenticated profile using the existing auth/me contract', async () => {
    let method = '';
    let payload: Record<string, unknown> = {};
    globalThis.fetch = async (url, init) => {
      method = String(init?.method ?? 'GET');
      if (method === 'PUT') payload = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: '00000000-0000-0000-0000-000000000001', username: 'student', email: 'student@example.test', displayName: method === 'PUT' ? 'Mai Học' : 'Học viên', roles: ['STUDENT'], createdAt: '2025-02-01T00:00:00Z' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    authTokenService.setSession({ accessToken: 'in-memory-token' });
    const profile = await authService.getCurrentUser();
    expect(profile?.email).toBe('student@example.test');
    const updated = await authService.updateProfile({ displayName: 'Mai Học' });
    expect(updated.fullName).toBe('Mai Học');
    expect(method).toBe('PUT');
    expect(payload).toEqual({ displayName: 'Mai Học' });
  });

  it('loads saved learning goals and sends only the supported preference fields', async () => {
    const calls: { url: string; method: string; body?: unknown }[] = [];
    globalThis.fetch = async (url, init) => {
      const method = String(init?.method ?? 'GET');
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url: String(url), method, body });
      return new Response(JSON.stringify(state(body?.selectedHskLevel ?? 4, body?.targetDailyMinutes ?? 45)), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const current = await studentLearningPreferencesService.get();
    const updated = await studentLearningPreferencesService.update({ selectedHskLevel: 5, targetDailyMinutes: 60 });
    expect(current.selectedHskLevel).toBe(4);
    expect(current.dailyGoal.targetMinutes).toBe(45);
    expect(updated.selectedHskLevel).toBe(5);
    expect(updated.dailyGoal.targetMinutes).toBe(60);
    expect(calls.map((call) => call.method)).toEqual(['GET', 'PUT']);
    expect(calls[1].body).toEqual({ selectedHskLevel: 5, targetDailyMinutes: 60 });
    expect(calls.every((call) => call.url.includes('/learning/me'))).toBe(true);
  });

  it('surfaces API save failures without fabricating a successful preference update', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'Temporary failure' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    await expect(studentLearningPreferencesService.update({ selectedHskLevel: 3, targetDailyMinutes: 30 })).rejects.toThrow();
  });
});
