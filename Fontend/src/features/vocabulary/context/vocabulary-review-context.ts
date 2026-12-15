import { createContext } from 'react';
import type { ReviewQueueItem, VocabularyItem, SRSRating } from '../types';

export interface VocabularyReviewContextType {
  reviewQueue: ReviewQueueItem[];
  isPreparingReview: boolean;
  reviewError: string | null;
  startReviewSession: () => void;
  reviewSingleWord: (word: VocabularyItem) => void;
  exitReviewSession: () => void;
  setReviewQueue: React.Dispatch<React.SetStateAction<ReviewQueueItem[]>>;
  onRateWord: (vocabId: string, rating: SRSRating) => void;
  onFinishSession: (stats: { sessionId: string; count: number }) => void;
}

export const VocabularyReviewContext = createContext<VocabularyReviewContextType | null>(null);
