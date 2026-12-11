import React, { useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { httpClient } from '../../../core/api/client/http-client';
import type { ReviewQueueItem, VocabularyItem, SRSRating, UserVocabularyState, SRSState } from '../types';
import { predictIntervalLabels } from '../srsEngine';
import { useLearningState } from '../../learning';
import { VocabularyReviewContext } from './vocabulary-review-context';

function mapReviewVocabulary(dto: any): VocabularyItem {
  let examples: VocabularyItem['examples'] = [];
  try {
    const parsed = dto.examplesJson ? JSON.parse(dto.examplesJson) : [];
    if (Array.isArray(parsed)) examples = parsed.map((example: any) => ({ hanzi: example.zh || example.hanzi || '', pinyin: example.pinyin || '', meaning: example.meaningVi || example.meaning || '' }));
  } catch { /* Invalid optional examples do not block a review session. */ }
  const hskLevel = Number(dto.hskLevel || 1) as VocabularyItem['hskLevel'];
  return {
    id: dto.id, hanzi: dto.hanzi || '', pinyin: dto.pinyin || '', primaryMeaning: dto.meaningVi || '',
    meanings: dto.meaningVi ? [dto.meaningVi] : [], wordType: dto.partOfSpeech || 'Từ vựng', hskLevel,
    lessonId: dto.lessonId || '', lessons: Array.isArray(dto.lessons) ? dto.lessons : [],
    lessonSource: `HSK ${hskLevel}${dto.levelLabel ? ` · ${dto.levelLabel}` : ''}`, examples, audioUrl: dto.audioUrl,
  };
}

const emptyUserState = (vocabularyId: string): UserVocabularyState => ({
  vocabularyId, status: 'learning', firstLearnedAt: '', lastReviewedAt: '', nextReviewAt: '', reviewCount: 0, correctCount: 0, isDueToday: true,
});

const initialSrsState = (vocabularyId: string): SRSState => ({ vocabularyId, stability: 1, difficulty: 5, interval: 1, repetitions: 0, easeFactor: 2.5 });

export const VocabularyReviewProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const { state, recordSrsReview, completeSrsSession } = useLearningState();
  const [reviewQueue, setReviewQueue] = useState<ReviewQueueItem[]>([]);
  const [isPreparingReview, setIsPreparingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const makeQueueItem = useCallback((vocabulary: VocabularyItem, userState?: UserVocabularyState): ReviewQueueItem => {
    const srsState = state.userSrsStates[vocabulary.id] || initialSrsState(vocabulary.id);
    return { vocabulary, userState: userState || emptyUserState(vocabulary.id), srsState, predictedIntervals: predictIntervalLabels(srsState) };
  }, [state.userSrsStates]);

  const startReviewSession = useCallback(async () => {
    setIsPreparingReview(true);
    setReviewError(null);
    try {
      const progress = await httpClient.get<Record<string, UserVocabularyState>>('/learning/me/vocabulary');
      const dueIds = Object.entries(progress || {}).filter(([, value]) => value.isDueToday).map(([id]) => id);
      const resolved = await Promise.allSettled(dueIds.map((id) => httpClient.get<any>(`/content/vocabularies/${encodeURIComponent(id)}`)));
      const queue = resolved.flatMap((result, index) => {
        if (result.status !== 'fulfilled' || !result.value?.id) return [];
        const id = dueIds[index];
        return [makeQueueItem(mapReviewVocabulary(result.value), progress[id])];
      });
      setReviewQueue(queue);
      navigate('/vocabulary?mode=flashcard');
    } catch {
      setReviewError('Không thể tải lịch ôn tập. Vui lòng thử lại.');
    } finally {
      setIsPreparingReview(false);
    }
  }, [makeQueueItem, navigate]);

  const reviewSingleWord = useCallback((word: VocabularyItem) => {
    setReviewError(null);
    setReviewQueue([makeQueueItem(word, state.userVocabStates[word.id])]);
    navigate('/vocabulary?mode=flashcard');
  }, [makeQueueItem, navigate, state.userVocabStates]);

  const exitReviewSession = useCallback(() => navigate('/vocabulary'), [navigate]);
  const onRateWord = useCallback((vocabId: string, rating: SRSRating) => recordSrsReview(vocabId, rating), [recordSrsReview]);
  const onFinishSession = useCallback((stats?: { count?: number; xp?: number }) => {
    completeSrsSession(stats?.xp ?? 30, stats?.count ?? reviewQueue.length);
  }, [completeSrsSession, reviewQueue.length]);

  const value = useMemo(() => ({ reviewQueue, isPreparingReview, reviewError, startReviewSession, reviewSingleWord, exitReviewSession, setReviewQueue, onRateWord, onFinishSession }), [reviewQueue, isPreparingReview, reviewError, startReviewSession, reviewSingleWord, exitReviewSession, onRateWord, onFinishSession]);
  return <VocabularyReviewContext.Provider value={value}>{children}</VocabularyReviewContext.Provider>;
};
