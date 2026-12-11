import { describe, expect, it } from 'bun:test';
import { playPronunciation, type AudioPlaybackElement } from '../features/lesson/audio-playback';
import { applyReviewRating } from '../features/vocabulary/review-session-actions';
import { toggleVocabularySave } from '../features/vocabulary/vocabulary-actions';
import { mapVocabularyDto } from '../features/vocabulary/vocabulary-utils';
import type { ReviewQueueItem, VocabularyItem } from '../features/vocabulary/types';

const word: VocabularyItem = {
  id: 'word/1', hanzi: '你好', pinyin: 'nǐ hǎo', meanings: ['xin chào'], primaryMeaning: 'xin chào',
  wordType: 'Cụm từ', hskLevel: 1, lessonId: '', lessonSource: 'HSK 1', examples: [], audioUrl: '/audio/ni-hao.mp3',
};

const queueItem = (id: string): ReviewQueueItem => ({
  vocabulary: { ...word, id },
  userState: { vocabularyId: id, status: 'learning', firstLearnedAt: '', lastReviewedAt: '', nextReviewAt: '', reviewCount: 0, correctCount: 0, isDueToday: true },
  srsState: { vocabularyId: id, stability: 1, difficulty: 5, interval: 1, repetitions: 0, easeFactor: 2.5 },
  predictedIntervals: { again: '1 ngày', hard: '2 ngày', good: '3 ngày', easy: '5 ngày' },
});

describe('S04 vocabulary behavior', () => {
  it('maps vocabulary API fields, pronunciation audio, and bilingual examples', () => {
    expect(mapVocabularyDto({
      id: 'vocab-api-7', hskLevel: 2, hanzi: '你好', pinyin: 'nǐ hǎo', meaningVi: 'xin chào',
      partOfSpeech: 'Cụm từ', lessonId: 'lesson-2', audioUrl: '/audio/ni-hao.mp3',
      examplesJson: '[{"zh":"你好！","pinyin":"Nǐ hǎo!","meaningVi":"Xin chào!"}]',
    })).toMatchObject({
      id: 'vocab-api-7', hanzi: '你好', pinyin: 'nǐ hǎo', primaryMeaning: 'xin chào',
      lessonId: 'lesson-2', audioUrl: '/audio/ni-hao.mp3',
      examples: [{ hanzi: '你好！', pinyin: 'Nǐ hǎo!', meaning: 'Xin chào!' }],
    });
  });

  it('adds and removes a saved word through the learning API contract', async () => {
    const calls: Array<{ method: string; path: string; body?: unknown }> = [];
    const api = {
      post: async <T,>(path: string, body?: unknown) => {
        calls.push({ method: 'POST', path, body });
        return { userVocabStates: { 'word/1': { vocabularyId: 'word/1', status: 'learning', reviewCount: 0 } } } as T;
      },
      delete: async <T,>(path: string) => { calls.push({ method: 'DELETE', path }); return { userVocabStates: {} } as T; },
    };

    const saved = await toggleVocabularySave(api, {}, word);
    expect(calls[0]).toEqual({ method: 'POST', path: '/learning/me/vocabulary', body: { vocabularyId: 'word/1', hanzi: '你好', pinyin: 'nǐ hǎo' } });
    expect(saved['word/1']).toMatchObject({ vocabularyId: 'word/1', status: 'learning', reviewCount: 0 });

    const removed = await toggleVocabularySave(api, saved, word);
    expect(calls[1]).toEqual({ method: 'DELETE', path: '/learning/me/vocabulary/word%2F1' });
    expect(removed).toEqual({});
  });

  it('records the selected SRS rating and advances or finishes the active queue', () => {
    const recorded: Array<[string, string]> = [];
    const record = (id: string, rating: 'again' | 'hard' | 'good' | 'easy') => recorded.push([id, rating]);
    const queue = [queueItem('first'), queueItem('second')];

    expect(applyReviewRating(queue, 0, 'hard', record)).toEqual({ nextIndex: 1, isFinished: false, repeatThisWord: true });
    expect(applyReviewRating(queue, 0, 'again', record)?.repeatThisWord).toBe(true);
    expect(applyReviewRating(queue, 0, 'good', record)?.repeatThisWord).toBe(false);
    expect(applyReviewRating(queue, 1, 'easy', record)).toEqual({ nextIndex: 1, isFinished: true, repeatThisWord: false });
    expect(recorded).toEqual([['first', 'hard'], ['first', 'again'], ['first', 'good'], ['second', 'easy']]);
    expect(applyReviewRating(queue, 2, 'good', record)).toBeNull();
  });

  it('plays provided pronunciation audio and falls back to speech when playback errors', async () => {
    let audio: AudioPlaybackElement | undefined;
    let resolvedUrl = '';
    const states: boolean[] = [];
    let spoken = '';
    const env = {
      createAudio: (url: string) => { resolvedUrl = url; return (audio = { onended: null, onerror: null, play: async () => undefined }); },
      resolveUrl: (url: string) => `app${url}`,
      speak: (text: string, _slow: boolean, onStart: () => void) => { spoken = text; onStart(); },
    };

    playPronunciation(env, '你好', '/audio/ni-hao.mp3', false, (state) => states.push(state));
    expect(resolvedUrl).toBe('app/audio/ni-hao.mp3');
    expect(states).toEqual([true]);
    audio?.onended?.();
    expect(states).toEqual([true, false]);

    playPronunciation(env, '你好', '/audio/broken.mp3', false, (state) => states.push(state));
    audio?.onerror?.();
    expect(spoken).toBe('你好');
    expect(states.slice(-2)).toEqual([false, true]);
  });
});
