import { afterEach, describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { adminOperationsService } from '../management/admin/services/admin-operations.service';
import { authTokenService } from '../core/api/client/auth-token.service';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  authTokenService.clearTokens();
});

describe('Admin AI Provider Management V2', () => {
  it('calls verify-and-save endpoint and returns saved=false with testResult on failure', async () => {
    authTokenService.setSession({ accessToken: 'admin-token' });
    let capturedUrl = '';
    let capturedBody: Record<string, unknown> = {};

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(
        JSON.stringify({
          saved: false,
          config: {
            provider: 'OpenAI',
            baseUrl: 'https://api.openai.com/v1',
            model: 'gpt-4o-mini',
            apiKeyMasked: '****1111',
            hasApiKey: true,
            connectionStatus: 'CONNECTED',
            providers: [],
            featureRouting: {},
          },
          testResult: {
            success: false,
            statusCode: 401,
            errorType: 'AUTH_ERROR',
            message: 'API Key không hợp lệ.',
            latencyMs: 42,
            availableModels: [],
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await adminOperationsService.verifyAndSaveAiProviderConfig({
      provider: 'Gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'invalid-key',
    });

    expect(capturedUrl).toContain('admin/operations/ai-config/verify-and-save');
    expect(capturedBody.provider).toBe('Gemini');
    expect(result.saved).toBe(false);
    expect(result.testResult.success).toBe(false);
    expect(result.config?.provider).toBe('OpenAI');
  });

  it('uses Burgundy #641C2B tokens and keeps Advanced Config collapsed by default in AdminAIManagementView', () => {
    const viewPath = path.resolve(
      import.meta.dir,
      '../management/admin/pages/operations/AdminAIManagementView.tsx'
    );
    const source = fs.readFileSync(viewPath, 'utf8');

    expect(source).toContain('Kiểm tra kết nối & Lưu cấu hình');
    expect(source).toContain('useState<boolean>(false)');
    expect(source).toContain('Cấu hình nâng cao');
    expect(source).toContain('Nhập Model ID thủ công');
    expect(source).not.toContain('#eff6ff');
    expect(source).not.toContain('#2563eb');
    expect(source).not.toContain('#E60012');
  });
});
