import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formatLessonSource, mapVocabularyDto } from '../features/vocabulary/vocabulary-utils';

describe('Vocabulary Deduplication & Multi-Lesson Display Contracts', () => {
  test('formatLessonSource formats single linked lesson accurately instead of ambiguous levelLabel "1"', () => {
    const label = formatLessonSource(
      1,
      [{ lessonId: 'l-7', hskLevel: 1, lessonNumber: 7, titleVi: 'Hôm nay thứ mấy?' }],
      '1'
    );
    expect(label).toBe('HSK 1 · Bài 7');
    expect(label).not.toBe('HSK 1 · 1');
  });

  test('formatLessonSource formats multi-lesson words cleanly in sorted order without duplicates', () => {
    const label = formatLessonSource(
      2,
      [
        { lessonId: 'l-14', hskLevel: 2, lessonNumber: 14, titleVi: 'Bài 14' },
        { lessonId: 'l-1', hskLevel: 2, lessonNumber: 1, titleVi: 'Bài 1' },
        { lessonId: 'l-1b', hskLevel: 2, lessonNumber: 1, titleVi: 'Bài 1 dup' },
      ],
      '2'
    );
    expect(label).toBe('HSK 2 · Bài 1, Bài 14');
  });

  test('formatLessonSource does not invent a source when Backend provides none', () => {
    expect(formatLessonSource(1, [], '1')).toBe('HSK 1');
    expect(formatLessonSource(3, undefined, undefined)).toBe('HSK 3');
  });

  test('vocabulary mapping carries the published pronunciation audio and actual example data', () => {
    const vocabulary = mapVocabularyDto({
      id: 'vocab-1', hskLevel: 2, hanzi: '你好', pinyin: 'nǐ hǎo', meaningVi: 'xin chào',
      audioUrl: '/audio/ni-hao.mp3', examplesJson: '[{"zh":"你好！","pinyin":"Nǐ hǎo!","meaningVi":"Xin chào!"}]',
    });
    expect(vocabulary.audioUrl).toBe('/audio/ni-hao.mp3');
    expect(vocabulary.examples).toEqual([{ hanzi: '你好！', pinyin: 'Nǐ hǎo!', meaning: 'Xin chào!' }]);
  });

  test('VocabularyCard & VocabularyDetailDrawer support multi-lesson indicator without hiding duplicates via CSS', () => {
    const cardSrc = readFileSync(resolve(import.meta.dir, '../features/vocabulary/components/VocabularyCard.tsx'), 'utf-8');
    const drawerSrc = readFileSync(resolve(import.meta.dir, '../features/vocabulary/components/VocabularyDetailDrawer.tsx'), 'utf-8');

    expect(cardSrc).toContain('vocabulary.lessonSource');
    expect(cardSrc).not.toContain('display: none');
    expect(drawerSrc).toContain('vocabulary.lessonSource');
    expect(drawerSrc).toContain('vocabulary.examples.length');
  });
});

