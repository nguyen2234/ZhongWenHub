import { describe, expect, test } from 'bun:test';
import { parseHomeworkUtcDate } from '../features/homework/homework-dates';
import { studentAttemptService } from '../features/homework/services/student-attempt.service';

describe('homework UTC dates', () => {
  test('treats SQL UTC timestamps without a zone as UTC', () => {
    expect(parseHomeworkUtcDate('2026-12-15T01:57:56.7854801')).toBe(Date.parse('2026-12-15T01:57:56.785Z'));
  });

  test('preserves explicit UTC and offset timestamps', () => {
    expect(parseHomeworkUtcDate('2026-12-15T01:57:56Z')).toBe(Date.parse('2026-12-15T08:57:56+07:00'));
  });

  test('starts the countdown from the server UTC time', () => {
    const attempt = studentAttemptService.rememberServerAttempt({
      submissionId: 'utc-date-test', assignmentId: 'utc-assignment-test',
      startedAt: '2026-12-15T01:57:56', timeLimitMinutes: 30,
    }, 'utc-student-test');
    expect(attempt.startedAt).toBe('2026-12-15T01:57:56.000Z');
    expect(attempt.expiresAt).toBe('2026-12-15T02:27:56.000Z');
  });
});
