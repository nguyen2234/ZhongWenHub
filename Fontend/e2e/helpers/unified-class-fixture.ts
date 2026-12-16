import { expect, type APIRequestContext } from '@playwright/test';
import { testCredentials } from '../config/test-credentials.config';
import { apiUrl } from './api-url';

type Credential = { email: string; password: () => string };

export async function fixtureToken(request: APIRequestContext, credential: Credential): Promise<string> {
  const response = await request.post(apiUrl('/auth/login'), {
    data: { usernameOrEmail: credential.email, password: credential.password() },
  });
  expect(response.ok(), `fixture login failed (${response.status()})`).toBe(true);
  const body = await response.json() as { accessToken: string };
  expect(body.accessToken).toBeTruthy();
  return body.accessToken;
}

export const authHeaders = (token: string) => ({ Authorization: `Bearer ${token}` });

export function dateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function classPeriod() {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 35);
  return { start, end, startDate: dateInput(start), endDate: dateInput(end) };
}

export async function approveClass(request: APIRequestContext, packageId: string, teacherToken: string) {
  const managerToken = await fixtureToken(request, testCredentials.contentManager);
  const submitted = await request.post(apiUrl(`/teacher/packages/${packageId}/submit-approval`), { headers: authHeaders(teacherToken) });
  expect(submitted.ok(), `submit class failed (${submitted.status()})`).toBe(true);
  const approved = await request.post(apiUrl(`/content-manager/courses/${packageId}/approve`), { headers: authHeaders(managerToken) });
  expect(approved.ok(), `approve class failed (${approved.status()})`).toBe(true);
  const result = await request.get(apiUrl(`/teacher/packages/${packageId}`), { headers: authHeaders(teacherToken) });
  expect(result.ok()).toBe(true);
  const pkg = await result.json() as { linkedClassId?: string; status: string };
  expect(pkg.status).toBe('OPEN');
  expect(pkg.linkedClassId, 'approval creates the linked class').toBeTruthy();
  return pkg.linkedClassId!;
}

export async function createDraftClass(request: APIRequestContext, teacherToken: string, title: string, feeVnd = 0) {
  const period = classPeriod();
  const created = await request.post(apiUrl('/teacher/packages'), { headers: authHeaders(teacherToken), data: {
    title, description: 'Synthetic class acceptance fixture', hskLevelId: 'level-hsk-1', feeVnd,
    totalSessions: 10, capacity: 20, startDate: period.startDate, endDate: period.endDate,
    scheduleSummary: 'Thứ Bảy 19:00–20:30', assignmentTemplates: [],
  } });
  expect(created.status()).toBe(201);
  const pkg = await created.json() as { id: string };
  return { packageId: pkg.id, period };
}

export async function createApprovedClass(request: APIRequestContext, teacherToken: string, title: string, feeVnd = 0) {
  const draft = await createDraftClass(request, teacherToken, title, feeVnd);
  return { ...draft, classId: await approveClass(request, draft.packageId, teacherToken) };
}

export async function configureWeeklySchedule(request: APIRequestContext, classId: string, teacherToken: string) {
  const response = await request.put(apiUrl(`/teacher/classes/${classId}/schedules`), { headers: authHeaders(teacherToken), data: [
    { dayOfWeek: 'SATURDAY', startTime: '19:00', endTime: '20:30', timezone: 'Asia/Ho_Chi_Minh', locationType: 'ONLINE' },
  ] });
  expect(response.ok(), `configure schedule failed (${response.status()})`).toBe(true);
}

export async function enrollFreeClass(request: APIRequestContext, packageId: string) {
  const studentToken = await fixtureToken(request, testCredentials.student);
  const response = await request.post(apiUrl(`/teaching-packages/${packageId}/enroll`), { headers: authHeaders(studentToken), data: {} });
  expect(response.ok(), `free enrollment failed (${response.status()})`).toBe(true);
  const enrollment = await response.json() as { status: string };
  expect(enrollment.status).toBe('APPROVED');
  return studentToken;
}
