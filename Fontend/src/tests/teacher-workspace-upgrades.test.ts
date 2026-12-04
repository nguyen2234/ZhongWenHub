// @ts-ignore
import { describe, it, expect } from 'bun:test';
import { TEACHER_NAV_GROUPS } from '../management/shared/config/navigation.config';
import { managementRoutes } from '../app/router/management.routes';
import { EMPTY_LESSON_SECTIONS } from '../management/teacher/services/teacher-lesson.service';

describe('Teacher Role Workspace Upgrades Contracts (TEACHER-01..12)', () => {
  it('1. TEACHER_NAV_GROUPS exposes the 5 groups including revenue & payment navigation', () => {
    expect(TEACHER_NAV_GROUPS.map((g) => g.title)).toEqual([
      'TỔNG QUAN',
      'QUẢN LÝ GIẢNG DẠY',
      'NGHIỆP VỤ CHUYÊN MÔN',
      'TRÍ TUỆ NHÂN TẠO',
      'HỖ TRỢ',
    ]);

    const paths = TEACHER_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.path));
    expect(paths).toEqual([
      '/management/teacher/dashboard',
      '/management/teacher/calendar',
      '/management/teacher/classes',
      '/management/teacher/students',
      '/management/teacher/packages',
      '/management/teacher/payments',
      '/management/teacher/curricula',
      '/management/teacher/lessons',
      '/management/teacher/assignments',
      '/management/teacher/grading',
      '/management/teacher/ai-analytics',
      '/management/teacher/support',
      '/management/teacher/settings',
    ]);
  });

  it('2. managementRoutes registers all Teacher routes without missing paths', () => {
    const mgmt = managementRoutes[0];
    const teacherRoute = mgmt.children?.find((c) => c.path === 'teacher');
    expect(teacherRoute).toBeDefined();

    const childPaths = (teacherRoute?.children || []).map((c) => c.path).filter(Boolean);
    expect(childPaths).toContain('dashboard');
    expect(childPaths).toContain('calendar');
    expect(childPaths).toContain('classes');
    expect(childPaths).toContain('classes/:classId');
    expect(childPaths).toContain('students');
    expect(childPaths).toContain('students/:studentId');
    expect(childPaths).toContain('curricula');
    expect(childPaths).toContain('lessons');
    expect(childPaths).toContain('assignments');
    expect(childPaths).toContain('grading');
    expect(childPaths).toContain('packages');
    expect(childPaths).toContain('ai-analytics');
    expect(childPaths).toContain('support');
    expect(childPaths).toContain('settings');
  });

  it('3. EMPTY_LESSON_SECTIONS matches unified lesson template schema', () => {
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.vocabularies)).toBe(true);
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.grammarPoints)).toBe(true);
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.examples)).toBe(true);
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.teachingFlow)).toBe(true);
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.practiceActivities)).toBe(true);
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.reviewQuestions)).toBe(true);
    expect(Array.isArray(EMPTY_LESSON_SECTIONS.customSections)).toBe(true);
  });
});
