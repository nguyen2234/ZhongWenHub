import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpenText, Check, ChevronLeft, ChevronRight, CircleAlert, LoaderCircle, RotateCcw, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AudioPlayerButton } from '../../lesson/components/AudioPlayerButton';
import { GrammarService, evaluateGrammarAnswer } from '../services/grammar.service';
import type { GrammarPoint } from '../types/grammar.types';
import '../grammar-page.css';

const hskOptions = [1, 2, 3, 4, 5, 6];
const categoryOptions = ['cơ bản', 'câu chữ', 'trợ từ', 'liên từ', 'bổ ngữ', 'phó từ'];

export const GrammarPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [hsk, setHsk] = useState<number | null>(null);
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: GrammarPoint[]; totalItems: number; totalPages: number }>({ items: [], totalItems: 0, totalPages: 1 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [practiceAnswer, setPracticeAnswer] = useState('');
  const [practiceResult, setPracticeResult] = useState<boolean | null>(null);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const pageSize = 20;

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      GrammarService.fetchGrammarPointsAsync({ hskLevel: hsk, category, searchQuery: query, page, pageSize })
        .then((response) => {
          if (!active) return;
          setResult(response);
          setSelectedId((current) => response.items.some((item) => item.id === current) ? current : response.items[0]?.id ?? null);
        })
        .catch(() => { if (active) setError('Không tải được kho ngữ pháp. Hãy thử lại.'); })
        .finally(() => { if (active) setLoading(false); });
    }, query ? 220 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [hsk, category, query, page, reloadCount]);

  const selected = useMemo(() => result.items.find((item) => item.id === selectedId) ?? null, [result.items, selectedId]);
  const changeQuery = (value: string) => { setQuery(value); setPage(1); };
  const changeHsk = (value: number | null) => { setHsk(value); setPage(1); };
  const changeCategory = (value: string) => { setCategory(value); setPage(1); };
  const resetFilters = () => { setQuery(''); setHsk(null); setCategory('all'); setPage(1); };
  const openPoint = (point: GrammarPoint) => { setSelectedId(point.id); setMobileDetail(true); setPracticeOpen(false); };
  const closePractice = () => { setPracticeOpen(false); setPracticeAnswer(''); setPracticeResult(null); };
  const submitPractice = () => {
    if (!selected?.practice || !practiceAnswer.trim()) return;
    setPracticeResult(evaluateGrammarAnswer(practiceAnswer, selected.practice));
  };

  useEffect(() => {
    if (!practiceOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') closePractice(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', closeOnEscape); };
  }, [practiceOpen]);

  return (
    <main className="grammar-workspace">
      <header className="grammar-page-heading">
        <div>
          <div className="grammar-eyebrow"><BookOpenText size={15} /> THƯ VIỆN HỌC TẬP</div>
          <h1>Ngữ pháp tiếng Trung <span>语法</span></h1>
          <p>Tra cứu cấu trúc, đọc ví dụ và luyện tập theo từng điểm ngữ pháp.</p>
        </div>
        <div className="grammar-published-count"><strong>{loading && result.totalItems === 0 ? '—' : result.totalItems}</strong><span>điểm ngữ pháp</span></div>
      </header>

      <section className="grammar-tools" aria-label="Tìm kiếm và lọc ngữ pháp">
        <label className="grammar-search">
          <Search size={18} aria-hidden="true" />
          <input value={query} onChange={(event) => changeQuery(event.target.value)} placeholder="Tìm tên, mã, công thức hoặc phần giải thích" aria-label="Tìm kiếm ngữ pháp" />
          {query && <button type="button" onClick={() => changeQuery('')} aria-label="Xóa tìm kiếm"><X size={16} /></button>}
        </label>
        <div className="grammar-filter-line">
          <div className="grammar-hsk-filter" aria-label="Lọc theo cấp HSK">
            <button type="button" className={hsk === null ? 'is-active' : ''} onClick={() => changeHsk(null)}>Tất cả</button>
            {hskOptions.map((level) => <button key={level} type="button" className={hsk === level ? 'is-active' : ''} aria-pressed={hsk === level} onClick={() => changeHsk(level)}>HSK {level}</button>)}
          </div>
          <label className="grammar-category-select"><span>Chủ điểm</span>
            <select value={category} onChange={(event) => changeCategory(event.target.value)} aria-label="Lọc theo chủ điểm">
              <option value="all">Tất cả chủ điểm</option>
              {categoryOptions.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </label>
          {(hsk !== null || category !== 'all' || query) && <button className="grammar-reset" type="button" onClick={resetFilters}><RotateCcw size={14} /> Xóa lọc</button>}
        </div>
      </section>

      <section className={`grammar-library ${mobileDetail ? 'show-detail' : ''}`} aria-label="Kho ngữ pháp">
        <aside className="grammar-index" aria-label="Danh sách ngữ pháp">
          <div className="grammar-index-heading"><div><strong>Danh sách</strong><span>{loading ? 'Đang cập nhật…' : `${result.items.length} mục trên trang`}</span></div></div>
          <div className="grammar-index-list" aria-busy={loading}>
            {result.items.map((point, index) => (
              <button type="button" key={point.id} className={`grammar-index-item ${selectedId === point.id ? 'is-selected' : ''}`} onClick={() => openPoint(point)} aria-current={selectedId === point.id ? 'true' : undefined}>
                <span className="grammar-index-number">{String((page - 1) * pageSize + index + 1).padStart(2, '0')}</span>
                <span className="grammar-index-copy"><span className="grammar-index-meta">HSK {point.hskLevel}{point.category ? ` · ${point.category}` : ''}</span><strong>{point.title}</strong>{point.pinyinTitle && <small>{point.pinyinTitle}</small>}</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
            {loading && result.items.length === 0 && <div className="grammar-index-state"><LoaderCircle className="grammar-spinner" size={23} /><span>Đang tải nội dung…</span></div>}
            {!loading && !error && result.items.length === 0 && <div className="grammar-index-state"><BookOpenText size={24} /><strong>Chưa có kết quả</strong><span>Thử từ khóa khác hoặc bỏ bớt bộ lọc.</span></div>}
          </div>
          {result.totalPages > 1 && <nav className="grammar-pagination" aria-label="Phân trang">
            <button type="button" aria-label="Trang trước" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={17} /></button><span>{page} / {result.totalPages}</span><button type="button" aria-label="Trang sau" disabled={page >= result.totalPages || loading} onClick={() => setPage((value) => Math.min(result.totalPages, value + 1))}><ChevronRight size={17} /></button>
          </nav>}
        </aside>

        <article className="grammar-reader" aria-live="polite">
        {error ? <div className="grammar-reader-state grammar-error-state"><CircleAlert size={23} /><strong>Không thể tải nội dung</strong><p>{error}</p><button type="button" onClick={() => { setError(null); setReloadCount((count) => count + 1); }}>Thử lại</button></div>
            : loading && !selected ? <div className="grammar-reader-state"><LoaderCircle className="grammar-spinner" size={26} /><span>Đang tải điểm ngữ pháp…</span></div>
            : !selected ? <div className="grammar-reader-state"><BookOpenText size={28} /><strong>Chọn một điểm ngữ pháp</strong><p>Nội dung chi tiết sẽ xuất hiện tại đây.</p></div>
            : <>
              <div className="grammar-reader-topline"><button type="button" className="grammar-back-mobile" onClick={() => setMobileDetail(false)}><ArrowLeft size={16} /> Danh sách</button><span>HSK {selected.hskLevel}</span>{selected.category && <span>{selected.category}</span>}{selected.difficulty && <span>{selected.difficulty}</span>}</div>
              <div className="grammar-title-row"><div><h2>{selected.title}</h2>{selected.pinyinTitle && <p className="grammar-pinyin-title">{selected.pinyinTitle}</p>}</div><span className="grammar-reader-code">{selected.code}</span></div>
              {selected.structure && <section className="grammar-formula"><div className="grammar-section-label">CÔNG THỨC</div><p>{selected.structure}</p></section>}
              {selected.explanation && <section className="grammar-explanation"><div className="grammar-section-label">CÁCH DÙNG</div><p>{selected.explanation}</p></section>}
              <section className="grammar-examples"><div className="grammar-examples-heading"><div><div className="grammar-section-label">VÍ DỤ</div><h3>Đặt trong câu</h3></div><span>{selected.examples.length} câu</span></div>
                {selected.examples.length ? <div className="grammar-example-list">{selected.examples.map((example, index) => <div className="grammar-example" key={`${selected.id}-${index}`}>
                  <span className="grammar-example-index">{String(index + 1).padStart(2, '0')}</span><div className="grammar-example-copy"><p className="grammar-example-chinese">{example.chinese}</p>{example.pinyin && <p className="grammar-example-pinyin">{example.pinyin}</p>}{example.vietnamese && <p className="grammar-example-translation">{example.vietnamese}</p>}</div>
                  {example.chinese && <AudioPlayerButton textToSpeak={example.chinese} variant="icon-only" size="md" label={`Nghe ví dụ ${example.chinese}`} />}
                </div>)}</div> : <p className="grammar-no-examples">Chưa có ví dụ cho điểm ngữ pháp này.</p>}
              </section>
              <footer className="grammar-reader-footer">
                {selected.lessonId ? <Link className="grammar-lesson-link" to={`/lesson/${encodeURIComponent(selected.lessonId)}`}>Mở bài học liên quan <ArrowRight size={16} /></Link> : <span className="grammar-no-link">Không có bài học liên quan</span>}
                {selected.practice && <button className="grammar-practice-action" type="button" onClick={() => { setPracticeAnswer(''); setPracticeResult(null); setPracticeOpen(true); }}>Luyện tập <ArrowRight size={16} /></button>}
              </footer>
            </>}
        </article>
      </section>

      {practiceOpen && selected?.practice && <div className="grammar-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closePractice(); }}>
        <section className="grammar-practice-dialog" role="dialog" aria-modal="true" aria-labelledby="grammar-practice-title">
          <header className="grammar-dialog-header"><div><div className="grammar-section-label">LUYỆN TẬP · HSK {selected.hskLevel}</div><h2 id="grammar-practice-title">{selected.title}</h2></div><button type="button" onClick={closePractice} aria-label="Đóng bài luyện tập"><X size={19} /></button></header>
          <div className="grammar-dialog-content"><p className="grammar-practice-prompt">{selected.practice.prompt}</p>
            {selected.practice.hint && <details className="grammar-practice-hint"><summary>Gợi ý</summary><p>{selected.practice.hint}</p></details>}
            {!!selected.practice.scrambledWords?.length && <div className="grammar-token-list" aria-label="Các từ gợi ý">{selected.practice.scrambledWords.map((token, index) => <button type="button" key={`${token}-${index}`} onClick={() => { setPracticeAnswer((value) => `${value.trim()}${value.trim() ? ' ' : ''}${token}`); answerRef.current?.focus(); }}>{token}</button>)}</div>}
            <label className="grammar-answer-label" htmlFor="grammar-answer">Câu trả lời</label><textarea ref={answerRef} id="grammar-answer" value={practiceAnswer} onChange={(event) => { setPracticeAnswer(event.target.value); setPracticeResult(null); }} placeholder="Nhập câu tiếng Trung" rows={3} disabled={practiceResult !== null} />
            {practiceResult !== null && <div className={`grammar-feedback ${practiceResult ? 'is-correct' : 'is-incorrect'}`} role="status">{practiceResult ? <Check size={18} /> : <CircleAlert size={18} />}<div><strong>{practiceResult ? 'Chính xác' : 'Chưa khớp với đáp án'}</strong>{selected.practice.explanation && <p>{selected.practice.explanation}</p>}{!practiceResult && <small>Đáp án tham khảo: {selected.practice.standardAnswer}</small>}</div></div>}
          </div>
          <footer className="grammar-dialog-footer">{practiceResult !== null ? <button type="button" className="grammar-submit-answer" onClick={closePractice}>Hoàn tất</button> : <button type="button" className="grammar-submit-answer" onClick={submitPractice} disabled={!practiceAnswer.trim()}>Kiểm tra câu trả lời</button>}</footer>
        </section>
      </div>}
    </main>
  );
};
