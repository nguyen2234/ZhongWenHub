// @ts-ignore
import { describe, it, expect } from 'bun:test';
import {
  HSK_CURRICULUM,
  getAllCurriculumLessons,
  findLessonMetadata,
} from '../features/learning/data/curriculumData';
import { HSK_LEVEL_TABS } from '../features/learning-path/components/HskCurriculumView';

describe('S02 curriculum metadata and lesson navigation contracts', () => {
  describe('HSK levels supported by the learning-path UI', () => {
    it('exposes only levels 1 through 6', () => {
      expect(HSK_LEVEL_TABS.map((tab) => tab.level)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('retains curriculum metadata used by learning-state and lesson services', () => {
      for (let level = 1; level <= 6; level++) {
        expect(HSK_CURRICULUM[level]).toBeDefined();
        expect(HSK_CURRICULUM[level].level).toBe(level);
      }
    });
  });

  describe('Curriculum lesson identity and navigation integrity', () => {
    it('keeps each static lesson ID unique across curriculum units', () => {
      const allLessons = getAllCurriculumLessons();
      const seenIds = new Set<string>();
      allLessons.forEach((lesson) => {
        expect(seenIds.has(lesson.id)).toBe(false);
        seenIds.add(lesson.id);
      });
      expect(seenIds.size).toBe(allLessons.length);
    });

    it('resolves valid metadata for all lesson actions across all levels', () => {
      const allLessons = getAllCurriculumLessons();
      allLessons.forEach((lesson) => {
        const meta = findLessonMetadata(lesson.id);
        expect(meta).toBeDefined();
        expect(meta?.id).toBe(lesson.id);
        expect(meta?.hanzi.length).toBeGreaterThan(0);
        expect(meta?.meaning.length).toBeGreaterThan(0);
        expect(meta?.durationMinutes).toBeGreaterThan(0);
      });
    });
  });
});
