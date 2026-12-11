import { describe, expect, it } from 'bun:test';
import { resolveAuthMockEnabled, resolveMockAdapterEnabled } from '../core/api/client/api-config';

describe('Authentication runtime isolation', () => {
  it('allows auth mocks only in isolated test runtimes', () => {
    expect(resolveAuthMockEnabled(true, 'development')).toBe(true);
    expect(resolveAuthMockEnabled(false, 'test')).toBe(true);
    expect(resolveAuthMockEnabled(false, 'development')).toBe(false);
    expect(resolveAuthMockEnabled(false, 'production')).toBe(false);
  });

  it('does not allow a public Vite flag to activate API mocks in production', () => {
    expect(resolveMockAdapterEnabled(false, 'production', 'true')).toBe(false);
    expect(resolveMockAdapterEnabled(false, 'development', 'true')).toBe(true);
    expect(resolveMockAdapterEnabled(true, 'production', undefined)).toBe(true);
  });
});
