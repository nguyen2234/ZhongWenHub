import { afterEach, describe, expect, it } from 'bun:test';
import { authTokenService } from '../core/api/client/auth-token.service';
import {
  findActivePackageEnrollment,
  isEnrollmentPendingOrApproved,
  studentTeachingPackagesService,
} from '../features/classes/services/student-teaching-packages.service';
import type { TeachingPackageEnrollmentDto } from '../management/teacher/services/teaching-package.service';

const originalFetch = globalThis.fetch;

const enrollment = (status: TeachingPackageEnrollmentDto['status']): TeachingPackageEnrollmentDto => ({
  id: 'enrollment-1', packageId: 'package-1', packageTitle: 'Gói HSK 2', feeVnd: 1200000,
  totalSessions: 12, scheduleSummary: 'Thứ 3, 5', teacherId: 'teacher-1', teacherName: 'Linh Nguyễn',
  studentId: 'student-1', studentName: 'Học viên', studentEmail: 'student@example.test', status, createdAt: '2026-12-01T10:00:00Z',
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  authTokenService.clearTokens();
});

describe('Student teaching package API behavior', () => {
  it('maps published catalog and detail requests to actual public endpoints', async () => {
    const calls: string[] = [];
    globalThis.fetch = async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify(url.toString().includes('package%2F1') ? { id: 'package/1', title: 'Chi tiết' } : [{ id: 'package/1', title: 'Gói thật', status: 'PUBLISHED' }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const list = await studentTeachingPackagesService.listPublished();
    const detail = await studentTeachingPackagesService.getPublished('package/1');
    expect(list[0].status).toBe('PUBLISHED');
    expect(detail.id).toBe('package/1');
    expect(calls.some((url) => url.includes('/teaching-packages'))).toBe(true);
    expect(calls.some((url) => url.includes('/teaching-packages/package%2F1'))).toBe(true);
  });

  it('sends only the optional student note and returns the backend enrollment state', async () => {
    let requestBody = '';
    globalThis.fetch = async (_url, init) => {
      requestBody = String(init?.body ?? '');
      return new Response(JSON.stringify(enrollment('PENDING')), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const result = await studentTeachingPackagesService.enroll('package-1', { note: '  Buổi tối phù hợp  ' });
    expect(JSON.parse(requestBody)).toEqual({ note: 'Buổi tối phù hợp' });
    expect(result.status).toBe('PENDING');
    expect(result.id).toBe('enrollment-1');
  });

  it('prevents duplicate pending or approved requests but allows a rejected request to be retried', () => {
    expect(isEnrollmentPendingOrApproved(enrollment('PENDING'))).toBe(true);
    expect(isEnrollmentPendingOrApproved(enrollment('APPROVED'))).toBe(true);
    expect(isEnrollmentPendingOrApproved(enrollment('REJECTED'))).toBe(false);
    expect(findActivePackageEnrollment([enrollment('REJECTED'), enrollment('PENDING')], 'package-1')?.status).toBe('PENDING');
    expect(findActivePackageEnrollment([enrollment('APPROVED')], 'other-package')).toBeNull();
  });

  it('does not turn failed enrollment reads into an empty list', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Unavailable' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    await expect(studentTeachingPackagesService.listMyEnrollments()).rejects.toThrow();
  });
});
