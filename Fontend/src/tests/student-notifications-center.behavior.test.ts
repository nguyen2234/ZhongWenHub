import { describe, expect, it } from 'bun:test';
import { getSafeStudentNotificationPath } from '../features/notifications/utils/student-notification-link';

describe('Student notification deep links', () => {
  it('keeps supported student route, query and fragment values on the app origin', () => {
    expect(getSafeStudentNotificationPath('/homework/assignment-10?from=notification#result')).toBe('/homework/assignment-10?from=notification#result');
    expect(getSafeStudentNotificationPath('/classes/class-02')).toBe('/classes/class-02');
  });

  it('rejects external, protocol-relative, malformed and management destinations', () => {
    expect(getSafeStudentNotificationPath('https://example.com/homework')).toBeNull();
    expect(getSafeStudentNotificationPath('//example.com/homework')).toBeNull();
    expect(getSafeStudentNotificationPath('/\\\\example.com')).toBeNull();
    expect(getSafeStudentNotificationPath('/management/admin/users')).toBeNull();
    expect(getSafeStudentNotificationPath('/classes/%2F..%2Fmanagement')).toBeNull();
    expect(getSafeStudentNotificationPath('javascript:alert(1)')).toBeNull();
  });
});
