import { describe, expect, it } from 'bun:test';
import { mapBankQuestionToHomework } from '../management/teacher/services/assignment-question-mapping';
import type { SharedExerciseItem } from '../features/exercise-engine/types';

const base: SharedExerciseItem = {
  id: 'q1', type: 'multiple-choice', title: 'Chọn đáp án', instruction: '',
  explanation: '', options: ['你好', '再见', '谢谢'], correctOptionIndex: 1,
};

describe('Bank questions in homework', () => {
  it('maps true/false only when the answer and choice order are unambiguous', () => {
    expect(mapBankQuestionToHomework({ ...base, type: 'true-false', options: ['Sai', 'Đúng'], correctOptionIndex: 1 }))
      .toEqual({ exerciseType: 'true-false', correctAnswer: 'B' });
    expect(mapBankQuestionToHomework({ ...base, type: 'true-false', options: [], correctAnswer: 'false' }))
      .toEqual({ exerciseType: 'true-false', correctAnswer: 'false' });
    expect(mapBankQuestionToHomework({ ...base, type: 'true-false', options: ['A', 'B'] })).toBeNull();
  });
  it('converts single-answer bank choices to the homework letter contract', () => {
    expect(mapBankQuestionToHomework(base)).toEqual({ exerciseType: 'single-choice', correctAnswer: 'B' });
    expect(mapBankQuestionToHomework({ ...base, correctOptionIndex: undefined, correctAnswer: '谢谢' }))
      .toEqual({ exerciseType: 'single-choice', correctAnswer: 'C' });
  });

  it('preserves fill answers and rejects incomplete or unsupported questions', () => {
    expect(mapBankQuestionToHomework({ ...base, type: 'fill-blank', correctAnswer: '学校' }))
      .toEqual({ exerciseType: 'fill-blank', correctAnswer: '学校' });
    expect(mapBankQuestionToHomework({ ...base, correctOptionIndex: undefined })).toBeNull();
    expect(mapBankQuestionToHomework({ ...base, type: 'sentence-order' })).toBeNull();
    expect(mapBankQuestionToHomework({ ...base, type: 'speaking' })).toBeNull();
  });
});
