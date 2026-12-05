// @ts-ignore
import { afterEach, describe, expect, it } from 'bun:test';
import { httpClient } from '../core/api/client/http-client';
import { HttpClient } from '../core/api/client/http-client';
import { ExcelIoService } from '../management/content-manager/services/excel-io.service';

const service = new ExcelIoService();
const originalGet = httpClient.get.bind(httpClient);
const originalPost = httpClient.post.bind(httpClient);
const previewResponse = { module: 'vocabularies', previewToken: 'token', expiresAtUtc: '2026-12-03T00:00:00Z', duplicateStrategy: 'SKIP' as const, totalRows: 1, createCount: 1, updateCount: 0, skipCount: 0, errorCount: 0, canConfirm: true, rows: [] };
afterEach(() => { httpClient.get = originalGet; httpClient.post = originalPost; });

describe('Content Manager Excel API flow', () => {
  it('keeps multipart boundary management with fetch and returns binary responses from the shared client', async () => {
    const priorFetch = globalThis.fetch;
    const client = new HttpClient({ baseUrl: 'http://localhost:5050/api/v1', timeoutMs: 1000 });
    let observedHeaders: Headers | null = null;
    globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      observedHeaders = new Headers(init?.headers);
      return new Response(new Blob(['binary']), { status: 200, headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
    }) as typeof fetch;
    try {
      const body = new FormData(); body.append('file', new Blob(['xlsx']), 'file.xlsx');
      await client.post('/content/excel/vocabularies/preview', body);
      expect(observedHeaders?.has('content-type')).toBe(false);
      const blob = await client.get<Blob>('/content/excel/vocabularies/template', { responseType: 'blob' });
      expect(blob.size).toBe(6);
      expect(observedHeaders?.get('accept')).toBe('*/*');
    } finally { globalThis.fetch = priorFetch; }
  });

  it('downloads only a documented template using the authenticated binary client', async () => {
    let call: unknown;
    httpClient.get = (async (url: string, options?: unknown) => { call = { url, options }; return new Blob(['xlsx']); }) as typeof httpClient.get;
    const blob = await service.downloadTemplate('grammar');
    expect(blob.size).toBe(4);
    expect(call).toEqual({ url: '/content/excel/grammar/template', options: { responseType: 'blob' } });
    await expect(service.downloadTemplate('curriculum')).rejects.toThrow('không hỗ trợ nhập');
  });

  it('sends multipart preview with file and selected duplicate strategy, then confirms the server token', async () => {
    const calls: Array<{ url: string; body?: unknown; options?: unknown }> = [];
    httpClient.post = (async (url: string, body?: unknown, options?: unknown) => {
      calls.push({ url, body, options });
      return url.endsWith('/preview') ? previewResponse : { module: 'vocabularies', createdCount: 1, updatedCount: 0, skippedCount: 0, defaultStatus: 'DRAFT', committedAtUtc: '2026-12-03T00:00:00Z' };
    }) as typeof httpClient.post;
    const file = new File(['hanzi'], 'words.xlsx');
    const preview = await service.previewImport('vocabularies', file, 'UPDATE');
    expect(calls[0].url).toBe('/content/excel/vocabularies/preview');
    expect((calls[0].options as { params: object }).params).toEqual({ duplicateStrategy: 'UPDATE' });
    expect(calls[0].body).toBeInstanceOf(FormData);
    expect(((calls[0].body as FormData).get('file') as File).name).toBe('words.xlsx');
    expect(preview.canConfirm).toBe(true);
    const committed = await service.confirmImport('vocabularies', preview.previewToken, 'UPDATE');
    expect(calls[1]).toEqual({ url: '/content/excel/vocabularies/confirm', body: { previewToken: 'token', duplicateStrategy: 'UPDATE' }, options: undefined });
    expect(committed.defaultStatus).toBe('DRAFT');
  });

  it('uses GET for filtered export and POST only when selected IDs are requested', async () => {
    const gets: unknown[] = []; const posts: unknown[] = [];
    httpClient.get = (async (url: string, options?: unknown) => { gets.push({ url, options }); return new Blob(['file']); }) as typeof httpClient.get;
    httpClient.post = (async (url: string, body?: unknown, options?: unknown) => { posts.push({ url, body, options }); return new Blob(['file']); }) as typeof httpClient.post;
    await service.exportFile('lessons', { hskLevel: 2, search: '  hello  ', status: 'PUBLISHED' });
    expect(gets[0]).toEqual({ url: '/content/excel/lessons/export', options: { responseType: 'blob', params: { hskLevel: 2, status: 'PUBLISHED', search: 'hello', from: undefined, to: undefined } } });
    await service.exportFile('exams', { selectedIds: ['a', 'b'], search: 'test' }, true);
    expect(posts[0]).toEqual({ url: '/content/excel/exams/export', body: { hskLevel: undefined, status: undefined, search: 'test', from: undefined, to: undefined, selectedIds: ['a', 'b'] }, options: { responseType: 'blob' } });
  });
});
