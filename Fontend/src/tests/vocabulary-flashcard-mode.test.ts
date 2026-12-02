// @ts-ignore
import { describe, it, expect } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { getRequestedVocabularyMode } from '../features/vocabulary/vocabulary-utils';

describe('P02 Vocabulary & Flashcards Contracts', () => {
  it('getRequestedVocabularyMode detects ?mode=flashcard and ignores other queries', () => {
    expect(getRequestedVocabularyMode('?mode=flashcard')).toBe('flashcard');
    expect(getRequestedVocabularyMode('?tab=all&mode=flashcard')).toBe('flashcard');
    expect(getRequestedVocabularyMode('?mode=other')).toBeNull();
    expect(getRequestedVocabularyMode('')).toBeNull();
  });

  it('VocabularyPage routes flashcard mode to the shared SRS review session', () => {
    const pageSrc = fs.readFileSync(
      path.resolve(__dirname, '../features/vocabulary/pages/VocabularyPage.tsx'),
      'utf8'
    );
    const bankSrc = fs.readFileSync(
      path.resolve(__dirname, '../features/vocabulary/components/VocabularyBank.tsx'),
      'utf8'
    );
    const reviewSrc = fs.readFileSync(
      path.resolve(__dirname, '../features/vocabulary/context/VocabularyReviewContext.tsx'),
      'utf8'
    );
    expect(pageSrc).toContain("get('mode') === 'flashcard'");
    expect(pageSrc).toContain('<ReviewSession');
    expect(bankSrc).toContain("if (filters.status !== 'all')");
    expect(bankSrc).toContain('/learning/me/vocabulary');
    expect(bankSrc).toContain('/content/vocabularies');
    expect(bankSrc).not.toContain('INITIAL_VOCABULARY_LIST');
    expect(reviewSrc).toContain('/learning/me/vocabulary');
    expect(reviewSrc).toContain('/content/vocabularies/');
    expect(reviewSrc).toContain('state.userVocabStates');
  });
});
