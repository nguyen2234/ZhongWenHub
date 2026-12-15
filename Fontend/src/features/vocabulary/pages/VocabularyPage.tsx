import React from 'react';
import { useLocation } from 'react-router-dom';
import { VocabularyBank } from '../components/VocabularyBank';
import { useVocabularyReview } from '../hooks/useVocabularyReview';
import { ReviewSession } from '../components/ReviewSession';
import './student-vocabulary-page.css';

export const VocabularyPage: React.FC = () => {
  const { startReviewSession, reviewSingleWord, reviewQueue, exitReviewSession, onRateWord, onFinishSession, isPreparingReview, reviewError } = useVocabularyReview();
  const location = useLocation();

  if (new URLSearchParams(location.search).get('mode') === 'flashcard') {
    return <ReviewSession queue={reviewQueue} onExit={exitReviewSession} onRateCard={onRateWord} onFinishSession={onFinishSession} />;
  }

  return (
    <div className="student-content-container student-vocabulary-page" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <VocabularyBank
        onStartReviewSession={startReviewSession}
        onReviewSingleWord={reviewSingleWord}
        isPreparingReview={isPreparingReview}
        reviewError={reviewError}
      />
    </div>
  );
};

export default VocabularyPage;
