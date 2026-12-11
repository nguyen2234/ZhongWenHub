import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { VocabularyItem } from '../types';
import { AudioPlayerButton } from '../../lesson/components/AudioPlayerButton';
import { HSKLevel } from '../../../design-system';

interface FlashcardProps { vocabulary: VocabularyItem; isRevealed: boolean; onReveal: () => void; }

export const Flashcard: React.FC<FlashcardProps> = ({ vocabulary, isRevealed, onReveal }) => {
  const example = vocabulary.examples[0];
  return (
    <article className="vocab-review-card" aria-live="polite">
      <div className="vocab-review-card-meta"><HSKLevel level={vocabulary.hskLevel} /><span>{vocabulary.wordType}</span></div>
      <div className="vocab-review-card-word">
        <span lang="zh">{vocabulary.hanzi}</span>
        <AudioPlayerButton textToSpeak={vocabulary.hanzi} audioUrl={vocabulary.audioUrl} variant="icon-only" size="lg" label={`Nghe ${vocabulary.hanzi}`} />
      </div>
      {!isRevealed ? <button className="vocab-review-reveal" type="button" onClick={onReveal}><Eye size={17} /> Hiện đáp án</button> : (
        <div className="vocab-review-answer">
          <p className="vocab-review-pinyin">{vocabulary.pinyin}</p>
          <p className="vocab-review-meaning">{vocabulary.primaryMeaning}</p>
          {example && <div className="vocab-review-example"><span lang="zh">{example.hanzi}</span>{example.pinyin && <span>{example.pinyin}</span>}{example.meaning && <small>{example.meaning}</small>}</div>}
        </div>
      )}
      <div className="vocab-review-card-foot"><span>HSK {vocabulary.hskLevel} · {vocabulary.lessonSource}</span>{isRevealed && <button type="button" onClick={onReveal}><EyeOff size={15} /> Ẩn đáp án</button>}</div>
    </article>
  );
};
