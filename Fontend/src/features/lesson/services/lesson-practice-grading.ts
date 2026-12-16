import { httpClient } from '../../../core/api/client/http-client';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LessonChoiceAttempt {
  attemptId: string;
  selectedIndex: number;
  isCorrect?: boolean;
  correctOptionIndex?: number;
  explanation?: string;
}

/** Keep an attempt ID and its answer together across retries and step navigation. */
export class LessonPracticeGrader {
  private readonly attempts = new Map<string, LessonChoiceAttempt>();
  private readonly lessonId?: string;

  constructor(lessonId?: string) {
    this.lessonId = lessonId;
  }

  supports(exercise: { sourceExerciseId?: string; sourceExerciseType?: string; sourceExerciseSkill?: string }) {
    const choiceTypes = ['multiple-choice', 'mcq', 'meaning', 'choice', 'reading_comprehension'];
    const skills = ['vocabulary', 'vocab', 'grammar', 'sentence', 'reading', 'listening',
      'hanzi', 'character', 'writing', 'pinyin', 'tone', 'phonetics'];
    return Boolean(this.lessonId && GUID.test(this.lessonId) && exercise.sourceExerciseId &&
      GUID.test(exercise.sourceExerciseId) && choiceTypes.includes(exercise.sourceExerciseType?.trim().toLowerCase() ?? '') &&
      skills.includes(exercise.sourceExerciseSkill?.trim().toLowerCase() ?? ''));
  }

  getAttempt(exerciseId: string) {
    return this.attempts.get(exerciseId);
  }

  async grade(exerciseId: string, selectedIndex: number): Promise<LessonChoiceAttempt & { isCorrect: boolean }> {
    if (!this.lessonId || !GUID.test(this.lessonId) || !GUID.test(exerciseId)) throw new Error('Mã bài học không hợp lệ.');
    let attempt = this.attempts.get(exerciseId);
    if (!attempt) {
      attempt = { attemptId: crypto.randomUUID(), selectedIndex };
      this.attempts.set(exerciseId, attempt);
    }
    if (attempt.selectedIndex !== selectedIndex) throw new Error('Hãy thử gửi lại đáp án đã chọn trước đó.');
    if (attempt.isCorrect !== undefined) return { ...attempt, isCorrect: attempt.isCorrect };
    const result = await httpClient.post<{
      attemptId: string;
      isCorrect: boolean;
      correctOptionIndex?: number;
      explanation?: string;
    }>(
      `/content/lessons/${encodeURIComponent(this.lessonId)}/practice-attempts/${encodeURIComponent(exerciseId)}`,
      { attemptId: attempt.attemptId, selectedIndex: attempt.selectedIndex },
    );
    if (result.attemptId !== attempt.attemptId || typeof result.isCorrect !== 'boolean') {
      throw new Error('Máy chủ trả kết quả không hợp lệ.');
    }
    attempt.isCorrect = result.isCorrect;
    attempt.correctOptionIndex = result.correctOptionIndex;
    attempt.explanation = result.explanation;
    return { ...attempt, isCorrect: result.isCorrect };
  }
}
