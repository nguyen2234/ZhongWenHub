import type { ReviewQueueItem, SRSRating } from './types';

export interface ReviewRatingTransition {
  nextIndex: number;
  isFinished: boolean;
  repeatThisWord: boolean;
}

export function applyReviewRating(
  queue: ReviewQueueItem[],
  currentIndex: number,
  rating: SRSRating,
  recordRating: (vocabularyId: string, rating: SRSRating) => void
): ReviewRatingTransition | null {
  const currentItem = queue[currentIndex];
  if (!currentItem) return null;

  recordRating(currentItem.vocabulary.id, rating);
  const isFinished = currentIndex >= queue.length - 1;
  return {
    nextIndex: isFinished ? currentIndex : currentIndex + 1,
    isFinished,
    repeatThisWord: rating === 'again' || rating === 'hard',
  };
}
