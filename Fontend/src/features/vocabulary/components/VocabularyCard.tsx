import React from 'react';
import { Bookmark, Check } from 'lucide-react';
import type { VocabularyItem, UserVocabularyState } from '../types';
import { AudioPlayerButton } from '../../lesson/components/AudioPlayerButton';
import { HSKLevel } from '../../../design-system';

interface VocabularyCardProps {
  vocabulary: VocabularyItem;
  userState?: UserVocabularyState;
  isSaved?: boolean;
  onToggleSave?: (vocab: VocabularyItem) => void;
  onClick: () => void;
}

export const VocabularyCard: React.FC<VocabularyCardProps> = ({ vocabulary, userState, isSaved = false, onToggleSave, onClick }) => {
  const saved = isSaved || Boolean(userState);
  const example = vocabulary.examples[0];

  return (
    <article className="vocab-entry">
      <div className="vocab-entry-meta">
        <HSKLevel level={vocabulary.hskLevel} />
        <span>{vocabulary.wordType}</span>
        {userState?.status === 'mastered' && <span className="vocab-status-label"><Check size={13} /> Đã thuộc</span>}
        {saved && userState?.status !== 'mastered' && <span className="vocab-status-label">Đang học</span>}
      </div>
      <button className="vocab-entry-open" type="button" onClick={onClick} aria-label={`Xem chi tiết ${vocabulary.hanzi}`}>
        <span className="vocab-entry-word">{vocabulary.hanzi}</span>
        <span className="vocab-entry-pronunciation">{vocabulary.pinyin}</span>
        <span className="vocab-entry-meaning">{vocabulary.primaryMeaning}</span>
      </button>
      <div className="vocab-entry-actions">
        {example ? <p className="vocab-entry-example"><span lang="zh">{example.hanzi}</span><span>{example.meaning}</span></p> : <span className="vocab-entry-source">{vocabulary.lessonSource}</span>}
        <div className="vocab-entry-tools">
          <AudioPlayerButton textToSpeak={vocabulary.hanzi} audioUrl={vocabulary.audioUrl} variant="icon-only" size="md" label={`Nghe phát âm ${vocabulary.hanzi}`} />
          {onToggleSave && <button className={`vocab-icon-button ${saved ? 'is-saved' : ''}`} type="button" aria-label={saved ? 'Bỏ lưu từ vựng' : 'Lưu từ vựng'} onClick={() => onToggleSave(vocabulary)}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} /></button>}
        </div>
      </div>
    </article>
  );
};
