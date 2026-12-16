import { describe, expect, test } from 'bun:test';
import { splitClozePassage, validateClozePassage } from '../features/exercise-engine/utils/cloze-passage';
import { normalizeParsedPayload } from '../management/admin/content/services/question-import';
import { getFormatAvailability, PRACTICE_FORMATS } from '../features/practice/data/exerciseFormats';

describe('structured practice content', () => {
  test('preserves structured fields and provenance from generated JSON imports', () => {
    const payloads = [
      { type: 'matching', matchingPairs: [{ id: '1', hanzi: '水', meaning: 'nước' }] },
      { type: 'listen-order', sentenceTokens: ['我', '来'], correctAnswer: '我来', audioUrl: '/audio/a.wav' },
      { type: 'listen-fill-blank', promptHanzi: '我___来', clozeBlanks: [{ id: '1', answer: '明天' }] },
      { type: 'reading-cloze', readingPassage: '我___来', clozeBlanks: [{ id: '1', answer: '明天', options: ['明天', '今天'] }] },
    ].map((payload) => ({ source: 'local', payload: { ...payload, sourceId: 'local', sourceLicense: 'INTERNAL_AUTHORED' } }));
    const result = normalizeParsedPayload(JSON.stringify({ questions: payloads }), 'fallback', 'fallback');
    expect(result[0].matchingPairs).toEqual(payloads[0].payload.matchingPairs);
    expect(result[1].sentenceTokens).toEqual(['我', '来']);
    expect(result[1].correctAnswer).toBe('我来');
    expect(result[2].clozeBlanks).toEqual([{ id: '1', answer: '明天', options: undefined }]);
    expect(result[3].readingPassage).toBe('我___来');
    expect(result[3].clozeBlanks?.[0].options).toEqual(['明天', '今天']);
    expect(result[3].sourceId).toBe('local');
  });

  test('renders sequential and numbered markers in their intended order', () => {
    expect(splitClozePassage('我___去___。')).toEqual([
      { text: '我' }, { blankIndex: 0 }, { text: '去' }, { blankIndex: 1 }, { text: '。' },
    ]);
    expect(splitClozePassage('{{2}}和【1】')).toEqual([
      { blankIndex: 1 }, { text: '和' }, { blankIndex: 0 },
    ]);
    const blanks = [{ id: '1', answer: '明天' }, { id: '2', answer: '学校' }];
    expect(validateClozePassage('我___去___。', blanks)).toBeNull();
    expect(validateClozePassage('{{1}}和{{1}}', blanks)).not.toBeNull();
    expect(validateClozePassage('___', blanks)).not.toBeNull();
    expect(validateClozePassage('___', [{ id: '1', answer: '明天', options: ['今天', '昨天'] }])).not.toBeNull();
  });

  test('reading cloze is available only when published questions exist at the selected level', () => {
    const format = PRACTICE_FORMATS.find((item) => item.type === 'reading-cloze')!;
    const meta = { publishedByType: { 'reading-cloze': 2 }, availableHskLevelsByType: { 'reading-cloze': [1] } };
    expect(getFormatAvailability(format, meta as never, undefined, 1).isAvailable).toBe(true);
    expect(getFormatAvailability(format, meta as never, undefined, 2).isAvailable).toBe(false);
  });

  test('counts only published questions for the selected HSK and explains missing content', () => {
    const format = PRACTICE_FORMATS.find((item) => item.type === 'matching')!;
    const meta = {
      publishedByType: { matching: 12 },
      publishedByTypeAndHsk: { matching: { 1: 5, 3: 7 } },
      availableHskLevelsByType: { matching: [1, 3] },
    };
    expect(getFormatAvailability(format, meta as never, undefined, 1)).toMatchObject({ count: 5, isAvailable: true });
    expect(getFormatAvailability(format, meta as never, undefined, 3)).toMatchObject({ count: 7, isAvailable: true });
    expect(getFormatAvailability(format, meta as never, undefined, 2)).toMatchObject({ count: 0, isAvailable: false, statusLabel: 'Chưa có câu hỏi HSK 2' });
    expect(getFormatAvailability(format, meta as never).count).toBe(12);
  });
});
