import { describe, expect, it } from 'bun:test';
import { mapBankQuestionToHomework } from '../management/teacher/services/assignment-question-mapping';
import type { SharedExerciseItem } from '../features/exercise-engine/types';

const base: SharedExerciseItem = {
  id: 'q1', type: 'multiple-choice', title: 'Chọn đáp án', instruction: '',
  explanation: '', options: ['你好', '再见', '谢谢'], correctOptionIndex: 1,
};

describe('Bank questions in homework', () => {
  it('maps structured questions only when all answer data is present', () => {
    expect(mapBankQuestionToHomework({ ...base, type: 'sentence-order', sentenceTokens: ['我', '喜欢', '中文'], correctAnswer: '我喜欢中文' }))
      .toEqual({ exerciseType: 'sentence-order', correctAnswer: '我喜欢中文', options: ['我', '喜欢', '中文'] });
    expect(mapBankQuestionToHomework({ ...base, type: 'sentence-order', sentenceTokens: ['我', '喜欢'], correctAnswer: '我喜欢中文' })).toBeNull();
    expect(mapBankQuestionToHomework({ ...base, type: 'sentence-order', sentenceTokens: ['ab', 'cd'], correctAnswer: 'acbd' })).toBeNull();
    expect(mapBankQuestionToHomework({ ...base, type: 'matching', matchingPairs: [
      { id: '1', hanzi: '你', meaning: 'bạn' }, { id: '2', hanzi: '好', meaning: 'tốt' },
    ] })).toEqual({ exerciseType: 'matching', options: ['你', '好', 'bạn', 'tốt'], correctAnswer: JSON.stringify({ 你: 'bạn', 好: 'tốt' }) });
    expect(mapBankQuestionToHomework({ ...base, type: 'matching', matchingPairs: [
      { id: '1', hanzi: '你', meaning: 'bạn' }, { id: '2', hanzi: '好', meaning: 'bạn' },
    ] })).toBeNull();
  });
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
