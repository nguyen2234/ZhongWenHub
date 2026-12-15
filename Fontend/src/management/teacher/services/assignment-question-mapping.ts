import type { SharedExerciseItem } from '../../../features/exercise-engine/types';

/**
 * Homework currently submits a single option letter or a text answer.
 * Only import bank questions whose answer can be represented by that contract.
 */
export function mapBankQuestionToHomework(question: SharedExerciseItem):
  { exerciseType: 'single-choice' | 'fill-blank' | 'true-false'; correctAnswer: string } | null {
  const type = String(question.type).trim().toLowerCase().replaceAll('_', '-');
  const answer = question.correctAnswer?.trim();
  if (type === 'true-false') {
    const booleanValue = (value?: string): boolean | undefined => {
      switch (value?.trim().toLowerCase()) {
        case 'true': case 'đúng': return true;
        case 'false': case 'sai': return false;
        default: return undefined;
      }
    };
    const options = question.options ?? [];
    if (options.length === 0) {
      const value = booleanValue(answer);
      return value === undefined ? null : { exerciseType: 'true-false', correctAnswer: String(value) };
    }
    if (options.length !== 2) return null;
    const values = options.map(booleanValue);
    if (values[0] === undefined || values[1] === undefined || values[0] === values[1]) return null;
    const index = Number.isInteger(question.correctOptionIndex) ? question.correctOptionIndex!
      : answer && /^[AB]$/i.test(answer) ? answer.toUpperCase().charCodeAt(0) - 65
      : booleanValue(answer) === undefined ? -1 : values.indexOf(booleanValue(answer));
    return index === 0 || index === 1
      ? { exerciseType: 'true-false', correctAnswer: index === 0 ? 'A' : 'B' } : null;
  }
  if (type === 'fill-blank') {
    const correctAnswer = answer || question.correctSentence?.trim();
    return correctAnswer ? { exerciseType: 'fill-blank', correctAnswer } : null;
  }
  if (type !== 'multiple-choice' && type !== 'single-choice') return null;
  const options = question.options;
  if (!options || options.length < 2) return null;
  let index = question.correctOptionIndex;
  if (index === undefined || !Number.isInteger(index) || index < 0 || index >= options.length) {
    index = answer ? options.findIndex((option) => option.trim() === answer) : -1;
    if (index < 0 && answer && /^[A-Z]$/i.test(answer)) index = answer.toUpperCase().charCodeAt(0) - 65;
  }
  if (index < 0 || index >= options.length || index > 25) return null;
  return { exerciseType: 'single-choice', correctAnswer: String.fromCharCode(65 + index) };
}
