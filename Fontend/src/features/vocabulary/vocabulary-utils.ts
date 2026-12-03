import type { HSKLevelNumber, VocabularyExample, VocabularyItem, VocabularyLessonRef } from './types';

export function parseExamplesJson(raw?: string): VocabularyExample[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value.map((item: any) => ({ hanzi: item.zh || item.hanzi || item.chinese || '', pinyin: item.pinyin || '', meaning: item.meaningVi || item.meaning || item.vietnamese || '' })) : [];
  } catch { return []; }
}

export function formatLessonSource(hskLevel: number, lessons?: VocabularyLessonRef[], levelLabel?: string): string {
  const lessonNumbers = Array.isArray(lessons) ? Array.from(new Set(lessons.map((lesson) => lesson.lessonNumber).filter((number) => number > 0))).sort((a, b) => a - b) : [];
  if (lessonNumbers.length) return `HSK ${hskLevel} · ${lessonNumbers.map((number) => `Bài ${number}`).join(', ')}`;
  if (levelLabel?.trim() && levelLabel.trim() !== String(hskLevel)) return `HSK ${hskLevel} · ${levelLabel.trim()}`;
  return `HSK ${hskLevel}`;
}

export function mapVocabularyDto(dto: any): VocabularyItem {
  const lessons: VocabularyLessonRef[] = Array.isArray(dto.lessons) ? dto.lessons : [];
  const hskLevel = Number(dto.hskLevel || 1) as HSKLevelNumber;
  return {
    id: dto.id, hanzi: dto.hanzi || '', pinyin: dto.pinyin || '', primaryMeaning: dto.meaningVi || '',
    meanings: dto.meaningVi ? [dto.meaningVi] : [], wordType: dto.partOfSpeech || 'Từ vựng', hskLevel,
    lessonId: dto.lessonId || '', lessons, homograph: dto.homograph || undefined,
    lessonSource: formatLessonSource(hskLevel, lessons, dto.levelLabel), examples: parseExamplesJson(dto.examplesJson), audioUrl: dto.audioUrl,
  };
}

export function getRequestedVocabularyMode(search: string): 'flashcard' | null {
  return new URLSearchParams(search).get('mode') === 'flashcard' ? 'flashcard' : null;
}
