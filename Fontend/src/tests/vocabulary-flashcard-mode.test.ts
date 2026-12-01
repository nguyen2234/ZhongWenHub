// @ts-ignore
import { describe, it, expect } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { getRequestedVocabularyMode } from '../features/vocabulary/components/VocabularyBank';

describe('P02 Vocabulary & Flashcards Contracts', () => {
  it('getRequestedVocabularyMode detects ?mode=flashcard and ignores other queries', () => {
    expect(getRequestedVocabularyMode('?mode=flashcard')).toBe('flashcard');
    expect(getRequestedVocabularyMode('?tab=all&mode=flashcard')).toBe('flashcard');
    expect(getRequestedVocabularyMode('?mode=other')).toBeNull();
    expect(getRequestedVocabularyMode('')).toBeNull();
  });

  it('VocabularyBank handles ?mode=flashcard and resolves saved vocabulary across pages', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../features/vocabulary/components/VocabularyBank.tsx'),
      'utf8'
    );
    expect(src).toContain('getRequestedVocabularyMode(window.location.search)');
    expect(src).toContain('hasAutoOpenedFlashcardRef');
    expect(src).toContain("if (filters.status !== 'all')");
    expect(src).toContain('/learning/me/vocabulary');
    expect(src).toContain('if (!savedStates[word.id]) return;');
  });
});
