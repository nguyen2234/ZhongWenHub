import { describe, expect, test } from 'bun:test';
import { getSafeManagementNotificationPath } from '../features/notifications/utils/management-notification-link';

describe('management notification links', () => {
  test('preserves internal workspace links and query parameters', () => {
    expect(getSafeManagementNotificationPath('/management/teacher/assignments?tab=grading'))
      .toBe('/management/teacher/assignments?tab=grading');
    expect(getSafeManagementNotificationPath('/management/teacher/support')).toBe('/management/teacher/support');
  });

  test('rejects external, encoded and traversal links', () => {
    for (const link of ['https://example.com', '//example.com', 'javascript:alert(1)',
      '/management/teacher/../admin', '/management/teacher%2fsupport', '/management/teacher\\support', '/homework']) {
      expect(getSafeManagementNotificationPath(link)).toBeNull();
    }
  });
});
