import React, { useEffect, useRef } from 'react';
import { Bookmark, Check, Clock3, MessageCircle, Volume2, X } from 'lucide-react';
import type { VocabularyItem, UserVocabularyState } from '../types';
import { AudioPlayerButton } from '../../lesson/components/AudioPlayerButton';
import { HSKLevel } from '../../../design-system';
import { useAITutor, ContextBuilder } from '../../ai-tutor';

interface VocabularyDetailDrawerProps {
  vocabulary: VocabularyItem | null;
  userState?: UserVocabularyState;
  isSaved?: boolean;
  onToggleSave?: (word: VocabularyItem) => void;
  onClose: () => void;
  onReviewSingleWord: (word: VocabularyItem) => void;
}

export const VocabularyDetailDrawer: React.FC<VocabularyDetailDrawerProps> = ({ vocabulary, userState, isSaved = false, onToggleSave, onClose, onReviewSingleWord }) => {
  const { openAITutor } = useAITutor();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!vocabulary) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    const handleEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
      previousFocus?.focus();
    };
  }, [vocabulary, onClose]);
  if (!vocabulary) return null;
  const saved = isSaved || Boolean(userState);

  return (
    <div className="vocab-drawer-layer">
      <button className="vocab-drawer-backdrop" type="button" aria-label="Đóng chi tiết từ vựng" onClick={onClose} />
      <aside className="vocab-drawer" role="dialog" aria-modal="true" aria-labelledby="vocab-drawer-title">
        <header className="vocab-drawer-header">
          <div className="vocab-entry-meta"><HSKLevel level={vocabulary.hskLevel} /><span>{vocabulary.wordType}</span></div>
          <button ref={closeButtonRef} className="vocab-icon-button" type="button" aria-label="Đóng" onClick={onClose}><X size={20} /></button>
        </header>

        <div className="vocab-drawer-scroll">
          <section className="vocab-drawer-word">
            <div className="vocab-drawer-hanzi" id="vocab-drawer-title" lang="zh">{vocabulary.hanzi}</div>
            <div className="vocab-drawer-pinyin">{vocabulary.pinyin}</div>
            <p>{vocabulary.primaryMeaning}</p>
            <AudioPlayerButton textToSpeak={vocabulary.hanzi} audioUrl={vocabulary.audioUrl} variant="outline" label="Nghe phát âm" />
          </section>

          <section className="vocab-detail-section">
            <h3>Trong câu</h3>
            {vocabulary.examples.length ? vocabulary.examples.map((example, index) => (
              <article className="vocab-example" key={`${example.hanzi}-${index}`}>
                <div className="vocab-example-copy">
                  <p lang="zh">{example.hanzi}</p>
                  {example.pinyin && <span>{example.pinyin}</span>}
                  {example.meaning && <small>{example.meaning}</small>}
                </div>
                {example.hanzi && <AudioPlayerButton textToSpeak={example.hanzi} variant="icon-only" size="md" label={`Nghe câu ví dụ ${index + 1}`} />}
              </article>
            )) : <p className="vocab-muted">Chưa có câu ví dụ cho từ này.</p>}
          </section>

          <section className="vocab-detail-section">
            <h3>Thông tin học tập</h3>
            <dl className="vocab-learning-facts">
              <div><dt>Trạng thái</dt><dd>{userState?.status === 'mastered' ? <><Check size={15} /> Đã thuộc</> : saved ? 'Đang học' : 'Chưa lưu'}</dd></div>
              {userState && <>
                <div><dt>Số lần ôn</dt><dd>{userState.reviewCount}</dd></div>
                <div><dt>Lần ôn gần nhất</dt><dd>{userState.lastReviewedAt || 'Chưa có'}</dd></div>
                <div><dt>Ôn tiếp theo</dt><dd><Clock3 size={15} /> {userState.isDueToday ? 'Đến hạn hôm nay' : userState.nextReviewAt || 'Chưa lên lịch'}</dd></div>
              </>}
              <div><dt>Giáo trình</dt><dd>{vocabulary.lessonSource}</dd></div>
            </dl>
          </section>
        </div>

        <footer className="vocab-drawer-footer">
          <div className="vocab-drawer-actions">
            {onToggleSave && <button className="vocab-secondary-action" type="button" onClick={() => onToggleSave(vocabulary)}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Đã lưu' : 'Lưu từ'}</button>}
            <button className="vocab-primary-action" type="button" onClick={() => onReviewSingleWord(vocabulary)}><Volume2 size={17} /> Ôn từ này</button>
          </div>
          <button className="vocab-tutor-action" type="button" onClick={() => {
            const context = ContextBuilder.build('vocabulary', { hskLevel: vocabulary.hskLevel, vocabularyIds: [vocabulary.id], vocabularyWord: { hanzi: vocabulary.hanzi, pinyin: vocabulary.pinyin, meaning: vocabulary.primaryMeaning } });
            onClose();
            openAITutor(context, `Giải thích từ "${vocabulary.hanzi}" (${vocabulary.pinyin}) giúp em.`);
          }}><MessageCircle size={16} /> Hỏi trợ giảng về từ này</button>
        </footer>
      </aside>
    </div>
  );
};
