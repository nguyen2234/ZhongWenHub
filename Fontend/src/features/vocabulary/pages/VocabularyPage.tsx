import React from 'react';
import { useLocation } from 'react-router-dom';
import { VocabularyBank } from '../components/VocabularyBank';
import { useVocabularyReview } from '../hooks/useVocabularyReview';
import { ReviewSession } from '../components/ReviewSession';
import { StudentSecondaryNav } from '../../../layouts/components/StudentSecondaryNav';
import { STUDENT_MAIN_NAV_ITEMS } from '../../../config/student-navigation.config';
import './student-vocabulary-page.css';

export const VocabularyPage: React.FC = () => {
  const { startReviewSession, reviewSingleWord, reviewQueue, exitReviewSession, onRateWord, onFinishSession, isPreparingReview, reviewError } = useVocabularyReview();
  const location = useLocation();

  if (new URLSearchParams(location.search).get('mode') === 'flashcard') {
    return <ReviewSession queue={reviewQueue} onExit={exitReviewSession} onRateCard={onRateWord} onFinishSession={onFinishSession} />;
  }

  return (
    <div className="student-content-container student-vocabulary-page" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Secondary Sub-navigation for Từ vựng */}
      <StudentSecondaryNav
        title="Từ vựng"
        items={STUDENT_MAIN_NAV_ITEMS.find((i) => i.id === 'vocabulary')?.secondaryFeatures || []}
      />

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
