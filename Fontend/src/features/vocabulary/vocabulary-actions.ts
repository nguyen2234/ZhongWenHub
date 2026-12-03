import type { UserVocabularyState, VocabularyItem } from './types';

export interface VocabularyProgressApi {
  post<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

function responseStates(response: any): Record<string, UserVocabularyState> | null {
  const states = response?.userVocabStates ?? response;
  return states && typeof states === 'object' && !Array.isArray(states) ? states as Record<string, UserVocabularyState> : null;
}

export async function toggleVocabularySave(
  api: VocabularyProgressApi,
  currentStates: Record<string, UserVocabularyState>,
  word: VocabularyItem
): Promise<Record<string, UserVocabularyState>> {
  const saved = Boolean(currentStates[word.id]);
  const response = saved
    ? await api.delete<any>(`/learning/me/vocabulary/${encodeURIComponent(word.id)}`)
    : await api.post<any>('/learning/me/vocabulary', { vocabularyId: word.id, hanzi: word.hanzi, pinyin: word.pinyin });
  const serverStates = responseStates(response);
  if (serverStates) return serverStates;

  const next = { ...currentStates };
  if (saved) delete next[word.id];
  else next[word.id] = {
    vocabularyId: word.id,
    status: 'learning',
    firstLearnedAt: '',
    lastReviewedAt: '',
    nextReviewAt: '',
    reviewCount: 0,
    correctCount: 0,
    isDueToday: false,
  };
  return next;
}
