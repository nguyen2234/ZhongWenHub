import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, RotateCw } from 'lucide-react';
import type { ReviewQueueItem, SRSRating } from '../types';
import { applyReviewRating } from '../review-session-actions';
import { Flashcard } from './Flashcard';

interface ReviewSessionProps {
  queue: ReviewQueueItem[];
  onExit: () => void;
  onFinishSession?: (stats: { sessionId: string; count: number }) => void;
  onRateCard?: (vocabId: string, rating: SRSRating) => void;
}

const ratings: { value: SRSRating; label: string; shortcut: string; className: string }[] = [
  { value: 'again', label: 'Ôn lại', shortcut: '1', className: 'is-again' },
  { value: 'hard', label: 'Khó', shortcut: '2', className: 'is-hard' },
  { value: 'good', label: 'Ổn', shortcut: '3', className: 'is-good' },
  { value: 'easy', label: 'Dễ', shortcut: '4', className: 'is-easy' },
];

export const ReviewSession: React.FC<ReviewSessionProps> = ({ queue: initialQueue, onExit, onFinishSession, onRateCard }) => {
  const sessionId = useRef(crypto.randomUUID());
  const [queue, setQueue] = useState(initialQueue);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [hardItems, setHardItems] = useState<ReviewQueueItem[]>([]);
  const current = queue[index];

  const reveal = useCallback(() => setRevealed((value) => !value), []);
  const rate = useCallback((rating: SRSRating) => {
    if (!revealed || !current) return;
    const transition = applyReviewRating(queue, index, rating, (id, nextRating) => onRateCard?.(id, nextRating));
    if (!transition) return;
    if (transition.repeatThisWord) setHardItems((items) => [...items, current]);
    setCompleted((value) => value + 1);
    if (!transition.isFinished) { setIndex(transition.nextIndex); setRevealed(false); }
    else { setFinished(true); onFinishSession?.({ sessionId: sessionId.current, count: queue.length }); }
  }, [revealed, current, onRateCard, index, queue, onFinishSession]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) return;
      if (event.code === 'Space') { event.preventDefault(); if (!revealed) setRevealed(true); }
      else if (revealed && ['1', '2', '3', '4'].includes(event.key)) rate(ratings[Number(event.key) - 1].value);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [revealed, rate]);

  const retry = (items = initialQueue) => { sessionId.current = crypto.randomUUID(); setQueue(items); setIndex(0); setRevealed(false); setFinished(false); setCompleted(0); setHardItems([]); };
  const progress = queue.length ? Math.min(finished ? 100 : (index / queue.length) * 100, 100) : 0;

  return (
    <main className="vocab-review-page">
      <header className="vocab-review-header">
        <button type="button" onClick={onExit}><ArrowLeft size={17} /> Kho từ vựng</button>
        <div className="vocab-review-progress"><span>{finished ? queue.length : Math.min(index + 1, queue.length)} / {queue.length} từ</span><div><i style={{ width: `${progress}%` }} /></div></div>
        <span className="vocab-review-header-label">Ôn tập</span>
      </header>

      <section className="vocab-review-content">
        {finished ? <div className="vocab-review-finish"><span className="vocab-review-finish-icon"><Check size={25} /></span><p className="vocab-eyebrow">PHIÊN ÔN TẬP</p><h1>Đã ôn xong {completed} từ</h1><p>Các lựa chọn của bạn đã được ghi nhận vào lịch ôn tập.</p><div>{hardItems.length > 0 && <button type="button" className="vocab-review-secondary" onClick={() => retry(hardItems)}><RotateCw size={16} /> Ôn lại {hardItems.length} từ khó</button>}<button type="button" className="vocab-review-primary" onClick={onExit}>Về kho từ vựng</button><button type="button" className="vocab-review-secondary" onClick={() => retry()}><RotateCw size={16} /> Ôn lại phiên này</button></div></div>
          : current ? <>
            <div className="vocab-review-instruction"><p className="vocab-eyebrow">NHỚ MẶT CHỮ VÀ Ý NGHĨA</p><h1>Bạn nhớ từ này chứ?</h1></div>
            <Flashcard vocabulary={current.vocabulary} isRevealed={revealed} onReveal={reveal} />
            {revealed ? <div className="vocab-review-ratings" aria-label="Đánh giá mức độ ghi nhớ">{ratings.map((rating) => <button key={rating.value} type="button" className={rating.className} onClick={() => rate(rating.value)}><span>{rating.label}</span><small>{current.predictedIntervals[rating.value]} · {rating.shortcut}</small></button>)}</div> : <p className="vocab-review-keyhint">Nhấn Space để hiện đáp án</p>}
          </> : <div className="vocab-review-finish"><span className="vocab-review-finish-icon"><Check size={24} /></span><h1>Chưa có từ đến hạn ôn</h1><p>Các từ đã lưu sẽ xuất hiện tại đây khi đến lịch ôn tập.</p><button type="button" className="vocab-review-primary" onClick={onExit}>Về kho từ vựng</button></div>}
      </section>
    </main>
  );
};
