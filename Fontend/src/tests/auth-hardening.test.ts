import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const readSrc = (relPath: string) =>
  readFileSync(resolve(process.cwd(), 'src', relPath), 'utf8');

describe('Auth Hardening & No-Mock Regression Guards (AUTH-001..003, CM-REAL)', () => {
  it('AUTH-001: StudentLayout redirects unauthenticated guests to /login and guards loading state', () => {
    const src = readSrc('layouts/StudentLayout.tsx');
    expect(src).toContain('if (isLoading)');
    expect(src).toContain('if (!isAuthenticated)');
    expect(src).toContain('to="/login"');
  });

  it('AUTH-002: ManagementHeader has no hardcoded Minh Anh / admin@zhongwenhub.edu.vn / Dashboard V2 fallbacks', () => {
    const src = readSrc('management/shared/components/ManagementHeader.tsx');
    expect(src).not.toContain('Minh Anh');
    expect(src).not.toContain('admin@zhongwenhub.edu.vn');
    expect(src).not.toContain('Dashboard V2');
    expect(src).toContain('useAuthContext');
  });

  it('AUTH-003: authService deduplicates concurrent refreshSession calls', () => {
    const src = readSrc('features/auth/services/authService.ts');
    expect(src).toContain('inFlightRefreshPromise');
  });

  it('CM-REAL: Content Manager services do not import mockContentManagerData', () => {
    const files = [
      'management/content-manager/services/content-moderation.service.ts',
      'management/content-manager/services/content-issues.service.ts',
      'management/content-manager/services/content-audit.service.ts',
      'management/content-manager/pages/ContentManagerDashboardPage.tsx',
      'management/content-manager/pages/ContentModerationPage.tsx',
      'management/content-manager/pages/ContentIssuesPage.tsx',
      'management/content-manager/pages/ContentAuditHistoryPage.tsx',
      'management/content-manager/pages/ContentQualityMetricsPage.tsx',
    ];
    for (const file of files) {
      expect(readSrc(file)).not.toContain('mockContentManagerData');
    }
  });
});
