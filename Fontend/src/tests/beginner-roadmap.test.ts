// @ts-ignore
import { describe, expect, it } from 'bun:test';
import { HANBEEGO_STUDENT_NAV_GROUPS } from '../config/student-navigation.config';

describe('Student learning-path navigation after S02', () => {
  it('routes the personal learning path to the backend-backed path view', () => {
    const courses = HANBEEGO_STUDENT_NAV_GROUPS.find((group) => group.id === 'courses');
    const personalPath = courses?.items.find((item) => item.id === 'beginner');

    expect(personalPath).toBeDefined();
    expect(personalPath?.label).toBe('Lộ trình cá nhân');
    expect(personalPath?.path).toBe('/learning-path');
  });

  it('keeps the published HSK curriculum as a separate navigation destination', () => {
    const courses = HANBEEGO_STUDENT_NAV_GROUPS.find((group) => group.id === 'courses');
    const curriculum = courses?.items.find((item) => item.id === 'curriculum');

    expect(curriculum).toBeDefined();
    expect(curriculum?.label).toBe('Giáo trình HSK');
    expect(curriculum?.path).toBe('/learning-path?mode=hsk');
  });
});
