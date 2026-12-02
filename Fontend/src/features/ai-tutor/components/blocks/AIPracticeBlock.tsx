import React, { useState } from 'react';
import { Target, CheckCircle2 } from 'lucide-react';
import type { AIPracticeBlockData } from '../../types';
import { ExerciseRenderer } from '../../../exercise-engine';

interface AIPracticeBlockProps {
  data: AIPracticeBlockData;
}

export const AIPracticeBlock: React.FC<AIPracticeBlockProps> = ({ data }) => {
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [orderedTokens, setOrderedTokens] = useState<string[]>([]);
  const [availableTokens, setAvailableTokens] = useState<string[]>(() => data.exercise.sentenceTokens || []);
  const [matchedPairs] = useState<string[]>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [selectedRight, setSelectedRight] = useState<string | null>(null);

  const [hasChecked, setHasChecked] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const handleSelectToken = (tok: string, idx: number) => {
    if (hasChecked) return;
    setOrderedTokens((prev) => [...prev, tok]);
    setAvailableTokens((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRemoveToken = (tok: string, idx: number) => {
    if (hasChecked) return;
    setOrderedTokens((prev) => prev.filter((_, i) => i !== idx));
    setAvailableTokens((prev) => [...prev, tok]);
  };

  const handleCheck = () => {
    if (data.exercise.type === 'sentence-order') {
      const assembled = orderedTokens.join('');
      const ok = assembled === data.exercise.correctSentence;
      setIsCorrect(ok);
      setHasChecked(true);
    } else {
      const ok = selectedOption === data.exercise.correctOptionIndex;
      setIsCorrect(ok);
      setHasChecked(true);
    }
  };

  const canCheck =
    data.exercise.type === 'sentence-order'
      ? orderedTokens.length > 0 && availableTokens.length === 0
      : selectedOption !== null;

  return (
    <div className="aitw-structured-block aitw-practice-block">
      <h3 className="aitw-structured-title"><Target size={15} aria-hidden="true" />Bài luyện tập</h3>

      {/* Reuse shared ExerciseRenderer */}
      <ExerciseRenderer
        exercise={data.exercise}
        hasChecked={hasChecked}
        isCorrect={isCorrect}
        selectedOption={selectedOption}
        onSelectOption={setSelectedOption}
        orderedTokens={orderedTokens}
        availableTokens={availableTokens}
        onSelectToken={handleSelectToken}
        onRemoveToken={handleRemoveToken}
        matchedPairs={matchedPairs}
        selectedLeft={selectedLeft}
        selectedRight={selectedRight}
        onLeftClick={(id) => setSelectedLeft(id)}
        onRightClick={(id) => setSelectedRight(id)}
      />

      {/* Check action */}
      {!hasChecked && (
        <div className="aitw-practice-actions">
          <button
            type="button"
            disabled={!canCheck}
            onClick={handleCheck}
            className="aitw-send-button"
          >
            <CheckCircle2 size={13} />
            <span>Kiểm tra câu trả lời</span>
          </button>
        </div>
      )}
    </div>
  );
};
