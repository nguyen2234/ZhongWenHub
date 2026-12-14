// @ts-ignore
import { describe, it, expect, afterEach } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { teachingPackageService } from '../management/teacher/services/teaching-package.service';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('P05 Teaching Packages & P06 Student Classes Contracts', () => {
  it('StudentClassesPage uses real teacherPortalService.getMyEnrolledClasses with zero MOCK_ENROLLED_CLASSES', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../features/classes/pages/StudentClassesPage.tsx'),
      'utf8'
    );
    expect(src).not.toContain('MOCK_ENROLLED_CLASSES');
    expect(src).toContain('teacherPortalService.getMyEnrolledClasses()');
  });

  it('uses the direct student course enrollment endpoint', async () => {
    let requestedUrl = '';
    globalThis.fetch = async (url: string) => {
      requestedUrl = String(url);
      return Response.json({ id: 'enr-1', status: 'APPROVED' });
    };

    const res = await teachingPackageService.enrollInPackage('pkg-1');
    expect(res.id).toBe('enr-1');
    expect(requestedUrl).toContain('/teaching-packages/pkg-1/enroll');
  });
});
