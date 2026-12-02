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

  it('teachingPackageService calls /teacher/packages and apply endpoint', async () => {
    const calls: string[] = [];
    globalThis.fetch = async (url: string) => {
      calls.push(String(url));
      return new Response(
        JSON.stringify({
          packageId: 'pkg-1',
          appliedVersion: 2,
          classId: 'cls-1',
          curriculumUpdated: true,
          createdDraftAssignmentsCount: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res = await teachingPackageService.applyToClass('pkg-1', 'cls-1', true);
    expect(res.appliedVersion).toBe(2);
    expect(calls[0]).toContain('/teacher/packages/pkg-1/apply/cls-1');
  });
});
