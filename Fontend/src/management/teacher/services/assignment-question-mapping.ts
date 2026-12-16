import type { SharedExerciseItem } from '../../../features/exercise-engine/types';

function canBuildSentence(tokens: string[], sentence: string): boolean {
  const normalize = (value: string) => value.replace(/\s/g, '');
  const parts = tokens.map(normalize);
  const target = normalize(sentence);
  if (parts.some(p => !p) || parts.reduce((n, p) => n + p.length, 0) !== target.length) return false;
  const visited = new Set<string>();
  const used = parts.map(() => false);
  const visit = (offset: number, count: number): boolean => {
    if (count === parts.length) return offset === target.length;
    const key = used.map(v => v ? '1' : '0').join('');
    if (visited.size >= 10000 || visited.has(key)) return false;
    visited.add(key);
    const tried = new Set<string>();
    for (let i = 0; i < parts.length; i++) {
      if (used[i] || tried.has(parts[i]) || !target.startsWith(parts[i], offset)) continue;
      tried.add(parts[i]);
      used[i] = true;
      if (visit(offset + parts[i].length, count + 1)) return true;
      used[i] = false;
    }
    return false;
  };
  return visit(0, 0);
}

/**
 * Only import bank questions whose answer can be represented by the
 * homework contract. Structured answers are validated again on the server.
 */
export function mapBankQuestionToHomework(question: SharedExerciseItem):
  { exerciseType: 'single-choice' | 'fill-blank' | 'true-false' | 'sentence-order' | 'matching'; correctAnswer: string; options?: string[] } | null {
  const type = String(question.type).trim().toLowerCase().replaceAll('_', '-');
  const answer = question.correctAnswer?.trim();
  if (type === 'sentence-order') {
    const tokens = question.sentenceTokens?.map(t => t.trim()).filter(Boolean) ?? [];
    const sentence = question.correctSentence?.trim() || answer;
    return sentence && tokens.length >= 2 && tokens.length <= 40 && new Set(tokens).size > 1
      && canBuildSentence(tokens, sentence)
      ? { exerciseType: 'sentence-order', correctAnswer: sentence, options: tokens } : null;
  }
  if (type === 'matching') {
    const pairs = question.matchingPairs?.map(p => [p.hanzi.trim(), p.meaning.trim()] as const) ?? [];
    const options = [...pairs.map(p => p[0]), ...pairs.map(p => p[1])];
    const correctAnswer = JSON.stringify(Object.fromEntries(pairs));
    return pairs.length >= 2 && pairs.length <= 40 && options.every(Boolean)
      && new Set(options).size === options.length && correctAnswer.length <= 2000
      ? { exerciseType: 'matching', correctAnswer, options } : null;
  }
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
