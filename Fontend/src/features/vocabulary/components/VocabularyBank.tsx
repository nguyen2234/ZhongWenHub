import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, BookOpen, Bookmark, LoaderCircle, RotateCw } from 'lucide-react';
import type { UserVocabularyState, VocabularyFilterOptions, VocabularyItem } from '../types';
import { VocabularyCard } from './VocabularyCard';
import { VocabularyFilters } from './VocabularyFilters';
import { VocabularyDetailDrawer } from './VocabularyDetailDrawer';
import { Button } from '../../../design-system';
import { httpClient } from '../../../core/api/client/http-client';
import { mapVocabularyDto } from '../vocabulary-utils';

interface VocabularyBankProps {
  onStartReviewSession?: () => void;
  onReviewSingleWord?: (word: VocabularyItem) => void;
  isPreparingReview?: boolean;
  reviewError?: string | null;
}

function getStateMap(response: any): Record<string, UserVocabularyState> | null {
  if (response?.userVocabStates && typeof response.userVocabStates === 'object') return response.userVocabStates;
  if (response && typeof response === 'object' && !Array.isArray(response)) return response;
  return null;
}

export const VocabularyBank: React.FC<VocabularyBankProps> = ({ onStartReviewSession, onReviewSingleWord, isPreparingReview = false, reviewError = null }) => {
  const [selectedWord, setSelectedWord] = useState<VocabularyItem | null>(null);
  const [savedStates, setSavedStates] = useState<Record<string, UserVocabularyState>>({});
  const [savedStatesLoaded, setSavedStatesLoaded] = useState(false);
  const [filters, setFilters] = useState<VocabularyFilterOptions>({ searchQuery: '', hskLevel: 'all', status: 'all' });
  const [items, setItems] = useState<VocabularyItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [completedRequestKey, setCompletedRequestKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const requestSequence = useRef(0);
  const detailCache = useRef<Record<string, VocabularyItem>>({});
  const pageSize = 24;
  const savedStateKey = filters.status === 'all' ? '' : Object.entries(savedStates).map(([id, value]) => `${id}:${value.status}`).sort().join(',');
  const requestKey = JSON.stringify([filters, page, retryKey, savedStateKey]);
  const loading = completedRequestKey !== requestKey || (filters.status !== 'all' && !savedStatesLoaded);

  const handleFilterChange = (updated: Partial<VocabularyFilterOptions>) => {
    setError(null);
    setFilters((current) => ({ ...current, ...updated }));
    setPage(1);
  };

  const retryLoading = () => { setError(null); setRetryKey((current) => current + 1); };

  useEffect(() => {
    let active = true;
    httpClient.get<Record<string, UserVocabularyState>>('/learning/me/vocabulary')
      .then((data) => { if (active && data && typeof data === 'object') setSavedStates(data); })
      .catch(() => { if (active) setSavedStates({}); })
      .finally(() => { if (active) setSavedStatesLoaded(true); });
    return () => { active = false; };
  }, []);

  const handleToggleSave = useCallback(async (word: VocabularyItem) => {
    const isSaved = Boolean(savedStates[word.id]);
    try {
      const response = isSaved
        ? await httpClient.delete<any>(`/learning/me/vocabulary/${encodeURIComponent(word.id)}`)
        : await httpClient.post<any>('/learning/me/vocabulary', { vocabularyId: word.id, hanzi: word.hanzi, pinyin: word.pinyin });
      const states = getStateMap(response);
      if (states) setSavedStates(states);
      else setSavedStates((current) => {
        const next = { ...current };
        if (isSaved) delete next[word.id];
        else next[word.id] = { vocabularyId: word.id, status: 'learning', firstLearnedAt: '', lastReviewedAt: '', nextReviewAt: '', reviewCount: 0, correctCount: 0, isDueToday: false };
        return next;
      });
      setError(null);
    } catch {
      setError('Không thể cập nhật kho từ vựng. Vui lòng đăng nhập hoặc thử lại.');
    }
  }, [savedStates]);

  useEffect(() => {
    let active = true;
    const requestId = ++requestSequence.current;
    const stillCurrent = () => active && requestSequence.current === requestId;
    if (filters.status !== 'all' && !savedStatesLoaded) {
      return () => { active = false; };
    }

    const load = async () => {
      let hasPartialErrors = false;
      try {
        let resultItems: VocabularyItem[];
        let total: number;
        let pages: number;

        if (filters.status !== 'all') {
          const ids = Object.entries(savedStates).filter(([, state]) => {
            if (filters.status === 'saved') return true;
            if (filters.status === 'learning') return state.status === 'learning' || state.status === 'reviewing';
            return state.status === 'mastered';
          }).map(([id]) => id);
          const fetched = await Promise.allSettled(ids.map((id) => detailCache.current[id] ? Promise.resolve(detailCache.current[id]) : httpClient.get<any>(`/content/vocabularies/${encodeURIComponent(id)}`).then(mapVocabularyDto)));
          if (!stillCurrent()) return;
          hasPartialErrors = fetched.some((item) => item.status === 'rejected');
          if (hasPartialErrors) setError('Một số từ đã lưu chưa tải được. Vui lòng thử lại.');
          const q = filters.searchQuery.trim().toLocaleLowerCase();
          resultItems = fetched.flatMap((item) => item.status !== 'fulfilled' ? [] : [item.value]).filter((item) => (filters.hskLevel === 'all' || item.hskLevel === filters.hskLevel) && (!q || `${item.hanzi} ${item.pinyin} ${item.primaryMeaning}`.toLocaleLowerCase().includes(q)));
          resultItems.forEach((item) => { detailCache.current[item.id] = item; });
          total = resultItems.length;
          pages = Math.max(1, Math.ceil(total / pageSize));
          resultItems = resultItems.slice((page - 1) * pageSize, page * pageSize);
        } else {
          const params: Record<string, string | number> = { page, pageSize, status: 'PUBLISHED' };
          if (filters.hskLevel !== 'all') params.hskLevel = filters.hskLevel;
          if (filters.searchQuery.trim()) params.search = filters.searchQuery.trim();
          const response = await httpClient.get<any>('/content/vocabularies', { params });
          if (!stillCurrent()) return;
          const raw = Array.isArray(response) ? response : response?.items || [];
          resultItems = raw.map(mapVocabularyDto);
          resultItems.forEach((item) => { detailCache.current[item.id] = item; });
          total = response?.totalItems ?? raw.length;
          pages = response?.totalPages ?? Math.max(1, Math.ceil(total / pageSize));
        }

        if (!stillCurrent()) return;
        if (!hasPartialErrors) setError(null);
        setItems(resultItems);
        setTotalItems(total);
        setTotalPages(pages);
      } catch {
        if (stillCurrent()) {
          setError('Không thể tải kho từ vựng. Kiểm tra kết nối rồi thử lại.');
          setItems([]);
          setTotalItems(0);
          setTotalPages(1);
        }
      } finally {
        if (stillCurrent()) setCompletedRequestKey(requestKey);
      }
    };
    void load();
    return () => { active = false; };
  }, [filters, page, savedStates, savedStatesLoaded, retryKey, requestKey]);

  const counts = useMemo(() => {
    const states = Object.values(savedStates);
    return {
      total: totalItems,
      saved: states.length,
      learning: states.filter((state) => state.status === 'learning' || state.status === 'reviewing').length,
      mastered: states.filter((state) => state.status === 'mastered').length,
      due: states.filter((state) => state.isDueToday).length,
    };
  }, [savedStates, totalItems]);

  return (
    <div className="vocab-workspace">
      <section className="vocab-study-strip">
        <div className="vocab-study-copy">
          <span className="vocab-study-icon"><BookOpen size={20} /></span>
          <div><p className="vocab-eyebrow">KHO TỪ CỦA BẠN</p><h2>Học từ trong ngữ cảnh</h2><p>Tìm nghĩa, nghe phát âm và lưu những từ bạn muốn ôn lại.</p></div>
        </div>
        <div className="vocab-study-summary"><span><Bookmark size={16} /> {counts.saved} từ đã lưu <span aria-hidden="true">·</span> {counts.due} đến hạn ôn</span><Button variant="primary" onClick={onStartReviewSession} disabled={isPreparingReview || counts.due === 0}>{isPreparingReview ? <LoaderCircle className="vocab-spin" size={16} /> : <RotateCw size={16} />} Ôn từ đến hạn <ArrowRight size={16} /></Button></div>
      </section>

      <VocabularyFilters filters={filters} onChange={handleFilterChange} counts={counts} />

      {reviewError && <div className="vocab-error" role="alert"><AlertCircle size={18} /><span>{reviewError}</span></div>}
      {error && <div className="vocab-error" role="alert"><AlertCircle size={18} /><span>{error}</span><button type="button" onClick={retryLoading}>Thử lại</button></div>}

      <section className="vocab-results" aria-labelledby="vocab-results-title" aria-busy={loading}>
        <div className="vocab-results-heading"><div><p className="vocab-eyebrow">DANH SÁCH TỪ</p><h2 id="vocab-results-title">{filters.status === 'all' ? 'Từ vựng xuất bản' : filters.status === 'mastered' ? 'Từ đã thuộc' : filters.status === 'learning' ? 'Từ đang học' : 'Từ đã lưu'} <span>{totalItems}</span></h2></div><p>Chọn một từ để xem ví dụ và thông tin ôn tập.</p></div>

        {loading && items.length === 0 ? <div className="vocab-state"><LoaderCircle className="vocab-spin" size={26} /><span>Đang tải từ vựng…</span></div>
          : error && items.length === 0 ? <div className="vocab-state"><AlertCircle size={26} /><strong>Chưa tải được danh sách</strong><span>Thử tải lại để tiếp tục tra cứu.</span><button type="button" onClick={retryLoading}>Thử lại</button></div>
          : items.length === 0 ? <div className="vocab-state"><BookOpen size={28} /><strong>{filters.status === 'all' ? 'Không có từ phù hợp' : 'Chưa có từ trong mục này'}</strong><span>{filters.status === 'all' ? 'Thử một từ khóa khác hoặc đổi cấp độ HSK.' : 'Lưu từ trong danh sách để xây dựng kho ôn tập cá nhân.'}</span>{(filters.searchQuery || filters.hskLevel !== 'all') && <button type="button" onClick={() => handleFilterChange({ searchQuery: '', hskLevel: 'all' })}>Xóa bộ lọc</button>}</div>
          : <div className="vocab-entry-grid">{items.map((word) => <VocabularyCard key={word.id} vocabulary={word} userState={savedStates[word.id]} isSaved={Boolean(savedStates[word.id])} onToggleSave={handleToggleSave} onClick={() => setSelectedWord(word)} />)}</div>}

        {totalPages > 1 && <nav className="vocab-pagination" aria-label="Phân trang từ vựng"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage((current) => Math.max(1, current - 1))}>Trước</button><span>Trang {page} / {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Sau</button></nav>}
      </section>

      <VocabularyDetailDrawer vocabulary={selectedWord} userState={selectedWord ? savedStates[selectedWord.id] : undefined} isSaved={Boolean(selectedWord && savedStates[selectedWord.id])} onToggleSave={handleToggleSave} onClose={() => setSelectedWord(null)} onReviewSingleWord={(word) => { setSelectedWord(null); onReviewSingleWord?.(word); }} />
    </div>
  );
};

export default VocabularyBank;
