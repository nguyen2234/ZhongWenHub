import { describe, expect, it } from 'bun:test';
import { getPublishedLessonNeighbors } from '../features/lesson/services/published-lesson-navigation';
import type { CurriculumTopicData } from '../features/learning-path/services/published-curriculum.service';

const topics = [{ lessons: [
  { id: 'second', dbId: 'DB-SECOND', lessonNumber: 2 },
  { id: 'first', dbId: 'DB-FIRST', lessonNumber: 1 },
] }, { lessons: [{ id: 'third', dbId: 'DB-THIRD', lessonNumber: 3 }] }] as CurriculumTopicData[];

describe('published lesson navigation', () => {
  it('uses server IDs and respects lesson order and case', () => {
    expect(getPublishedLessonNeighbors(topics, 'db-second')).toEqual({ found: true, previous: 'DB-FIRST', next: 'DB-THIRD', nextLessonNumber: 3 });
    expect(getPublishedLessonNeighbors(topics, 'first')).toEqual({ found: true, previous: null, next: 'DB-SECOND', nextLessonNumber: 2 });
    expect(getPublishedLessonNeighbors(topics, 'DB-THIRD')).toEqual({ found: true, previous: 'DB-SECOND', next: null, nextLessonNumber: null });
  });
  it('does not navigate to a missing or unpublished lesson', () => {
    expect(getPublishedLessonNeighbors(topics, 'missing')).toEqual({ found: false, previous: null, next: null, nextLessonNumber: null });
  });
  it('uses the published number when lesson numbers have gaps', () => {
    const sparse = [{ lessons: [
      { id: 'second', lessonNumber: 2 }, { id: 'fifth', lessonNumber: 5 },
    ] }] as CurriculumTopicData[];
    expect(getPublishedLessonNeighbors(sparse, 'second').nextLessonNumber).toBe(5);
  });
});
