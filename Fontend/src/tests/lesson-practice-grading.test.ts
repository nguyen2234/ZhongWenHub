import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { httpClient } from '../core/api/client/http-client';
import { LessonPracticeGrader } from '../features/lesson/services/lesson-practice-grading';

const lessonId = '11111111-1111-4111-8111-111111111111';
const exerciseId = '22222222-2222-4222-8222-222222222222';

describe('lesson choice grading', () => {
  let restore: (() => void) | undefined;
  afterEach(() => { restore?.(); restore = undefined; });

  it('only enables grading for real linked choice questions', () => {
    const grader = new LessonPracticeGrader(lessonId);
    expect(grader.supports({ sourceExerciseId: exerciseId, sourceExerciseType: 'multiple-choice', sourceExerciseSkill: 'vocabulary' })).toBe(true);
    expect(grader.supports({ sourceExerciseId: exerciseId, sourceExerciseType: 'multiple-choice', sourceExerciseSkill: 'speaking' })).toBe(false);
    expect(grader.supports({ sourceExerciseId: exerciseId, sourceExerciseType: 'matching' })).toBe(false);
    expect(grader.supports({ sourceExerciseId: '1', sourceExerciseType: 'multiple-choice' })).toBe(false);
    expect(new LessonPracticeGrader('1').supports({ sourceExerciseId: exerciseId, sourceExerciseType: 'multiple-choice' })).toBe(false);
  });

  it('reuses the same answer and attempt ID after a failed request', async () => {
    const calls: Array<{ endpoint: string; body: { attemptId: string; selectedIndex: number } }> = [];
    const post = spyOn(httpClient, 'post').mockImplementation(((endpoint: string, body: { attemptId: string; selectedIndex: number }) => {
      calls.push({ endpoint, body });
      if (calls.length === 1) return Promise.reject(new Error('network'));
      return Promise.resolve({ attemptId: body.attemptId, isCorrect: true, correctOptionIndex: 1, explanation: 'Server explanation' });
    }) as typeof httpClient.post);
    restore = () => post.mockRestore();
    const grader = new LessonPracticeGrader(lessonId);
    await expect(grader.grade(exerciseId, 2)).rejects.toThrow('network');
    await expect(grader.grade(exerciseId, 1)).rejects.toThrow();
    expect((await grader.grade(exerciseId, 2)).isCorrect).toBe(true);
    expect(grader.getAttempt(exerciseId)).toMatchObject({
      correctOptionIndex: 1,
      explanation: 'Server explanation',
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(calls[1]);
    expect(calls[0].endpoint).toBe(`/content/lessons/${lessonId}/practice-attempts/${exerciseId}`);
    expect(calls[0].body).not.toHaveProperty('isCorrect');
    await grader.grade(exerciseId, 2);
    expect(calls).toHaveLength(2);
  });
});
