import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Bookmark, Play, BookOpen, Layers, ChevronLeft, ChevronRight, Loader2, AlertCircle, X, Check } from 'lucide-react';
import {
  type VocabularyItem,
  type VocabularyFilterOptions,
  type HSKLevelNumber,
  type VocabularyExample,
  type VocabularyLessonRef,
  type UserVocabularyState,
} from '../types';
import { INITIAL_VOCABULARY_LIST } from '../data/vocabularyBank';
import { VocabularyCard } from './VocabularyCard';
import { VocabularyFilters } from './VocabularyFilters';
import { VocabularyDetailDrawer } from './VocabularyDetailDrawer';
import { Flashcard } from './Flashcard';
import { Button } from '../../../design-system';
import { httpClient } from '../../../core/api/client/http-client';
import { defaultApiConfig } from '../../../core/api/client/api-config';

interface VocabularyBankProps {
  onStartReviewSession?: () => void;
  onReviewSingleWord?: (word: VocabularyItem) => void;
}

function parseExamplesJson(raw: string | undefined): VocabularyExample[] {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: any) => ({
      hanzi: item.zh || item.hanzi || item.chinese || '',
      pinyin: item.pinyin || '',
      meaning: item.meaningVi || item.meaning || item.vietnamese || '',
    }));
  } catch {
    return [];
  }
}

export function formatLessonSource(hskLevel: number, lessons?: VocabularyLessonRef[], levelLabel?: string): string {
  if (Array.isArray(lessons) && lessons.length > 0) {
    const uniqueNumbers = Array.from(new Set(lessons.map((l) => l.lessonNumber).filter((n) => n > 0))).sort((a, b) => a - b);
    if (uniqueNumbers.length > 0) {
      return `HSK ${hskLevel} · ${uniqueNumbers.map((n) => `Bài ${n}`).join(', ')}`;
    }
  }
  if (levelLabel && levelLabel.trim() !== '' && levelLabel.trim() !== String(hskLevel)) {
    return `HSK ${hskLevel} · ${levelLabel.trim()}`;
  }
  return `HSK ${hskLevel} chuẩn quốc tế`;
}

function mapVocabularyDto(dto: any): VocabularyItem {
  const examples = parseExamplesJson(dto.examplesJson);
  const lessons: VocabularyLessonRef[] = Array.isArray(dto.lessons) ? dto.lessons : [];
  const hskNum = (dto.hskLevel || 1) as HSKLevelNumber;
  return {
    id: dto.id,
    hanzi: dto.hanzi || '',
    pinyin: dto.pinyin || '',
    primaryMeaning: dto.meaningVi || '',
    meanings: dto.meaningVi ? [dto.meaningVi] : [],
    wordType: dto.partOfSpeech || 'Từ vựng',
    hskLevel: hskNum,
    lessonId: dto.lessonId || 0,
    lessons,
    homograph: dto.homograph || undefined,
    lessonSource: formatLessonSource(hskNum, lessons, dto.levelLabel),
    examples,
  };
}

function matchesVocabularyFilter(item: VocabularyItem, filters: VocabularyFilterOptions): boolean {
  if (filters.hskLevel !== 'all' && item.hskLevel !== filters.hskLevel) {
    return false;
  }
  const q = filters.searchQuery.toLowerCase().trim();
  if (q) {
    return (
      item.hanzi.toLowerCase().includes(q) ||
      item.pinyin.toLowerCase().includes(q) ||
      item.primaryMeaning.toLowerCase().includes(q)
    );
  }
  return true;
}

export function getRequestedVocabularyMode(search: string): 'flashcard' | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  return params.get('mode') === 'flashcard' ? 'flashcard' : null;
}

export const VocabularyBank: React.FC<VocabularyBankProps> = () => {
  const [selectedWord, setSelectedWord] = useState<VocabularyItem | null>(null);
  const [savedStates, setSavedStates] = useState<Record<string, UserVocabularyState>>({});

  // Inline Flashcard Session state (non-SRS)
  const [flashcardDeck, setFlashcardDeck] = useState<VocabularyItem[] | null>(null);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [isFlashcardRevealed, setIsFlashcardRevealed] = useState(false);
  const fetchSeqRef = useRef(0);
  const savedVocabCacheRef = useRef<Record<string, VocabularyItem>>({});
  const hasAutoOpenedFlashcardRef = useRef(false);

  // Filters state
  const [filters, setFilters] = useState<VocabularyFilterOptions>({
    searchQuery: '',
    hskLevel: 'all',
    status: 'all',
  });

  // Async Data State
  const [items, setItems] = useState<VocabularyItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const pageSize = 24;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleFilterChange = (updated: Partial<VocabularyFilterOptions>) => {
    setFilters((prev) => ({ ...prev, ...updated }));
    setPage(1);
  };

  // Load real saved vocabulary states from SQL Server
  useEffect(() => {
    if (defaultApiConfig.useMock && typeof window === 'undefined') return;
    let mounted = true;
    httpClient
      .get<Record<string, UserVocabularyState>>('/learning/me/vocabulary')
      .then((data) => {
        if (mounted && data && typeof data === 'object') {
          setSavedStates(data);
        }
      })
      .catch(() => {
        // Unauthenticated visitors simply have no saved vocabulary yet
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleToggleSave = useCallback(async (word: VocabularyItem) => {
    const isCurrentlySaved = Boolean(savedStates[word.id]);
    try {
      if (isCurrentlySaved) {
        const state = await httpClient.delete<any>(`/learning/me/vocabulary/${encodeURIComponent(word.id)}`);
        if (state?.userVocabStates) {
          setSavedStates(state.userVocabStates);
        } else {
          setSavedStates((prev) => {
            const next = { ...prev };
            delete next[word.id];
            return next;
          });
        }
      } else {
        const state = await httpClient.post<any>('/learning/me/vocabulary', {
          vocabularyId: word.id,
          hanzi: word.hanzi,
          pinyin: word.pinyin,
        });
        if (state?.userVocabStates) {
          setSavedStates(state.userVocabStates);
        } else {
          setSavedStates((prev) => ({
            ...prev,
            [word.id]: {
              vocabularyId: word.id,
              status: 'learning',
              firstLearnedAt: new Date().toISOString().slice(0, 10),
              lastReviewedAt: new Date().toISOString().slice(0, 10),
              nextReviewAt: new Date().toISOString().slice(0, 10),
              reviewCount: 0,
              correctCount: 0,
              isDueToday: false,
            },
          }));
        }
      }
    } catch (err) {
      console.error('[VocabularyBank] Toggle save error:', err);
      setError('Vui lòng đăng nhập để lưu từ vựng vào kho cá nhân.');
    }
  }, [savedStates]);

  const handleUpdateWordStatus = useCallback(async (word: VocabularyItem, status: 'learning' | 'mastered') => {
    // Only persist status for explicitly saved personal vocabulary; unsaved cards can be flipped without silently saving.
    if (!savedStates[word.id]) return;
    try {
      const state = await httpClient.patch<any>(`/learning/me/vocabulary/${encodeURIComponent(word.id)}/status`, {
        status,
        hanzi: word.hanzi,
        pinyin: word.pinyin,
      });
      if (state?.userVocabStates) {
        setSavedStates(state.userVocabStates);
      } else {
        setSavedStates((prev) => ({
          ...prev,
          [word.id]: {
            ...(prev[word.id] || {
              vocabularyId: word.id,
              firstLearnedAt: new Date().toISOString().slice(0, 10),
              nextReviewAt: new Date().toISOString().slice(0, 10),
              reviewCount: 0,
              correctCount: 0,
              isDueToday: false,
            }),
            status,
            lastReviewedAt: new Date().toISOString().slice(0, 10),
            reviewCount: (prev[word.id]?.reviewCount || 0) + 1,
          },
        }));
      }
    } catch (err) {
      console.error('[VocabularyBank] Update status error:', err);
    }
  }, [savedStates]);

  const openFlashcardDeck = useCallback((deck: VocabularyItem[]) => {
    if (deck.length === 0) return;
    setFlashcardDeck(deck);
    setFlashcardIndex(0);
    setIsFlashcardRevealed(false);
  }, []);

  // Fetch Live Vocabulary from Backend SQL Server (guarded against stale async responses)
  useEffect(() => {
    let isMounted = true;
    const requestId = ++fetchSeqRef.current;
    setLoading(true);
    setError(null);

    const resolveSavedItems = async (statusFilter: VocabularyFilterOptions['status']): Promise<VocabularyItem[]> => {
      const targetIds = Object.entries(savedStates)
        .filter(([, st]) => {
          if (statusFilter === 'saved') return true;
          if (statusFilter === 'learning') return st.status === 'learning' || st.status === 'reviewing';
          if (statusFilter === 'mastered') return st.status === 'mastered';
          return false;
        })
        .map(([id]) => id);

      if (targetIds.length === 0) return [];

      if (defaultApiConfig.useMock && typeof window === 'undefined') {
        return INITIAL_VOCABULARY_LIST.filter((v) => targetIds.includes(v.id));
      }

      const missingIds = targetIds.filter((id) => !savedVocabCacheRef.current[id]);
      if (missingIds.length > 0) {
        const fetched = await Promise.allSettled(
          missingIds.map((id) => httpClient.get<any>(`/content/vocabularies/${encodeURIComponent(id)}`))
        );
        fetched.forEach((result) => {
          if (result.status === 'fulfilled' && result.value?.id) {
            savedVocabCacheRef.current[result.value.id] = mapVocabularyDto(result.value);
          }
        });
      }

      return targetIds
        .map((id) => savedVocabCacheRef.current[id])
        .filter((item): item is VocabularyItem => Boolean(item));
    };

    if (filters.status !== 'all') {
      resolveSavedItems(filters.status)
        .then((resolved) => {
          if (!isMounted || fetchSeqRef.current !== requestId) return;
          const filtered = resolved.filter((item) => matchesVocabularyFilter(item, filters));
          const total = filtered.length;
          const pages = Math.max(1, Math.ceil(total / pageSize));
          const safePage = Math.min(page, pages);
          const start = (safePage - 1) * pageSize;
          setItems(filtered.slice(start, start + pageSize));
          setTotalItems(total);
          setTotalPages(pages);
        })
        .catch((err) => {
          if (!isMounted || fetchSeqRef.current !== requestId) return;
          console.error('[VocabularyBank] Error loading saved vocabularies:', err);
          setError('Không thể tải danh sách từ vựng đã lưu. Vui lòng thử lại.');
          setItems([]);
          setTotalItems(0);
          setTotalPages(1);
        })
        .finally(() => {
          if (isMounted && fetchSeqRef.current === requestId) {
            setLoading(false);
          }
        });

      return () => {
        isMounted = false;
      };
    }

    // In unit test environment without real browser window
    if (defaultApiConfig.useMock && typeof window === 'undefined') {
      const filtered = INITIAL_VOCABULARY_LIST.filter((v) => matchesVocabularyFilter(v, filters));
      const start = (page - 1) * pageSize;
      const paged = filtered.slice(start, start + pageSize);
      setItems(paged);
      setTotalItems(filtered.length);
      setTotalPages(Math.max(1, Math.ceil(filtered.length / pageSize)));
      setLoading(false);
      return;
    }

    const queryParams: Record<string, string | number | undefined> = {
      page,
      pageSize,
      status: 'PUBLISHED',
    };
    if (filters.hskLevel !== 'all') {
      queryParams.hskLevel = filters.hskLevel;
    }
    if (filters.searchQuery.trim()) {
      queryParams.search = filters.searchQuery.trim();
    }

    httpClient
      .get<any>('/content/vocabularies', { params: queryParams })
      .then((res) => {
        if (!isMounted || fetchSeqRef.current !== requestId) return;
        const rawItems = Array.isArray(res) ? res : (res?.items || []);
        const total = res?.totalItems ?? rawItems.length;
        const pages = res?.totalPages ?? Math.max(1, Math.ceil(total / pageSize));

        const mapped: VocabularyItem[] = rawItems.map(mapVocabularyDto);
        mapped.forEach((item) => {
          savedVocabCacheRef.current[item.id] = item;
        });

        setItems(mapped);
        setTotalItems(total);
        setTotalPages(pages);
      })
      .catch((err) => {
        if (!isMounted || fetchSeqRef.current !== requestId) return;
        console.error('[VocabularyBank] Error fetching vocabularies:', err);
        setError('Không thể kết nối đến kho từ vựng SQL Server. Vui lòng thử lại.');
        setItems([]);
        setTotalItems(0);
        setTotalPages(1);
      })
      .finally(() => {
        if (isMounted && fetchSeqRef.current === requestId) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [filters, page, savedStates]);

  const visibleItems = items;

  // Counts for filter bar
  const counts = useMemo(() => {
    const savedList = Object.values(savedStates);
    const learning = savedList.filter((s) => s.status === 'learning' || s.status === 'reviewing').length;
    const mastered = savedList.filter((s) => s.status === 'mastered').length;

    return {
      total: totalItems,
      saved: savedList.length,
      learning,
      mastered,
    };
  }, [savedStates, totalItems]);

  const savedItemsInPage = useMemo(() => items.filter((v) => Boolean(savedStates[v.id])), [items, savedStates]);

  // Consume ?mode=flashcard (e.g. from DashboardPage or VocabularyReviewContext) once initial data is ready
  useEffect(() => {
    if (loading || hasAutoOpenedFlashcardRef.current) return;
    if (typeof window === 'undefined') return;
    if (getRequestedVocabularyMode(window.location.search) !== 'flashcard') return;

    const savedIds = Object.keys(savedStates);
    const cachedSaved = savedIds
      .map((id) => savedVocabCacheRef.current[id])
      .filter((item): item is VocabularyItem => Boolean(item));

    const deck = cachedSaved.length > 0
      ? cachedSaved
      : savedItemsInPage.length > 0
        ? savedItemsInPage
        : visibleItems;

    if (deck.length > 0) {
      hasAutoOpenedFlashcardRef.current = true;
      openFlashcardDeck(deck);
    }
  }, [loading, savedStates, savedItemsInPage, visibleItems, openFlashcardDeck]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)', width: '100%' }}>
      {/* =====================================================================
          1. FLASHCARD & SAVED VOCABULARY HERO BANNER
          ===================================================================== */}
      <section
        style={{
          padding: 'var(--space-5) var(--space-6)',
          borderRadius: 'var(--radius-xl)',
          backgroundColor: 'var(--surface)',
          border: '1.5px solid var(--border)',
          boxShadow: '0 4px 18px rgba(0, 0, 0, 0.04)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-xl)',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Bookmark size={24} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <h2 style={{ fontSize: 'var(--text-lg)', fontWeight: 700, margin: 0, color: 'var(--foreground)' }}>
                Flashcard &amp; Từ vựng đã lưu ({counts.saved} từ)
              </h2>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
              Lưu các từ quan trọng vào kho cá nhân và luyện lật thẻ Flashcard để ghi nhớ nhanh mặt chữ, phiên âm và nghĩa.
            </p>
          </div>
        </div>

        {/* Primary CTA */}
        <Button
          variant="primary"
          icon={<Play size={18} fill="currentColor" />}
          onClick={() => openFlashcardDeck(savedItemsInPage.length > 0 ? savedItemsInPage : visibleItems)}
          disabled={visibleItems.length === 0 && savedItemsInPage.length === 0}
          style={{
            minHeight: '46px',
            padding: '0 var(--space-6)',
            fontSize: 'var(--text-base)',
            fontWeight: 700,
          }}
        >
          LUYỆN FLASHCARD ({savedItemsInPage.length > 0 ? savedItemsInPage.length : visibleItems.length} TỪ)
        </Button>
      </section>

      {/* =====================================================================
          2. FILTERS & SEARCH BAR
          ===================================================================== */}
      <VocabularyFilters
        filters={filters}
        onChange={handleFilterChange}
        counts={counts}
      />

      {/* Error Notice */}
      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: '#FFF0F1',
            border: '1px solid #fed7da',
            color: '#E60012',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* =====================================================================
          3. VOCABULARY CARDS GRID
          ===================================================================== */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <BookOpen size={16} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, margin: 0, color: 'var(--foreground)' }}>
              Danh sách từ vựng ({totalItems} mục xuất bản)
            </h3>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
            Chạm thẻ để xem chi tiết & câu ví dụ
          </span>
        </div>

        {loading && items.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '60px 0', gap: '12px', color: '#64748b' }}>
            <Loader2 size={32} style={{ animation: 'grammarSpin 1s linear infinite', color: 'var(--primary, #E60012)' }} />
            <span style={{ fontSize: '14px', fontWeight: 600 }}>Đang tải danh sách từ vựng từ SQL Server...</span>
          </div>
        ) : visibleItems.length === 0 ? (
          /* Empty Search State */
          <div
            style={{
              padding: 'var(--space-8)',
              borderRadius: 'var(--radius-xl)',
              backgroundColor: 'var(--surface)',
              border: '1px dashed var(--border)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--space-2)',
            }}
          >
            <Layers size={32} style={{ color: 'var(--muted)' }} />
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--foreground)' }}>
              Không tìm thấy từ vựng phù hợp
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)' }}>
              {filters.hskLevel !== 'all'
                ? `Cấp độ HSK ${filters.hskLevel} hiện chưa có từ vựng xuất bản nào phù hợp với bộ lọc hiện tại.`
                : 'Thử tìm từ khóa khác hoặc điều chỉnh lại bộ lọc cấp độ HSK.'}
            </div>
            <button
              type="button"
              onClick={() => handleFilterChange({ searchQuery: '', hskLevel: 'all', status: 'all' })}
              style={{
                marginTop: 'var(--space-2)',
                padding: '6px 14px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--primary-light)',
                color: 'var(--primary)',
                border: 'none',
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 'var(--space-3-5)',
            }}
          >
            {visibleItems.map((vocab) => (
              <VocabularyCard
                key={vocab.id}
                vocabulary={vocab}
                userState={savedStates[vocab.id]}
                isSaved={Boolean(savedStates[vocab.id])}
                onToggleSave={handleToggleSave}
                onClick={() => setSelectedWord(vocab)}
              />
            ))}
          </div>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <nav
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              marginTop: 'var(--space-6)',
              padding: '12px',
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-xl)',
            }}
            aria-label="Phân trang từ vựng"
          >
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 14px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                backgroundColor: '#ffffff',
                color: page <= 1 ? '#94a3b8' : '#334155',
                cursor: page <= 1 ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                fontSize: '12px',
              }}
            >
              <ChevronLeft size={16} />
              <span>Trước</span>
            </button>

            <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
              Trang {page} / {totalPages} ({totalItems} từ vựng)
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 14px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                backgroundColor: '#ffffff',
                color: page >= totalPages ? '#94a3b8' : '#334155',
                cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                fontWeight: 600,
                fontSize: '12px',
              }}
            >
              <span>Sau</span>
              <ChevronRight size={16} />
            </button>
          </nav>
        )}
      </div>

      {/* =====================================================================
          4. VOCABULARY DETAIL SLIDE DRAWER
          ==================================================================== */}
      <VocabularyDetailDrawer
        vocabulary={selectedWord}
        userState={selectedWord ? savedStates[selectedWord.id] : undefined}
        isSaved={selectedWord ? Boolean(savedStates[selectedWord.id]) : false}
        onToggleSave={handleToggleSave}
        onClose={() => setSelectedWord(null)}
        onReviewSingleWord={(word) => {
          setSelectedWord(null);
          openFlashcardDeck([word]);
        }}
      />

      {/* =====================================================================
          5. INLINE FLASHCARD MODAL (NON-SRS)
          ==================================================================== */}
      {flashcardDeck && flashcardDeck[flashcardIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Luyện tập Flashcard"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            zIndex: 80,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'var(--space-4)',
            gap: 'var(--space-4)',
          }}
        >
          <div style={{ width: '100%', maxWidth: '560px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#ffffff' }}>
            <span style={{ fontSize: '14px', fontWeight: 700 }}>
              Thẻ {flashcardIndex + 1} / {flashcardDeck.length}
            </span>
            <button
              type="button"
              onClick={() => setFlashcardDeck(null)}
              aria-label="Đóng Flashcard"
              style={{
                background: 'rgba(255,255,255,0.15)',
                border: 'none',
                borderRadius: '999px',
                width: '36px',
                height: '36px',
                color: '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} />
            </button>
          </div>

          <Flashcard
            vocabulary={flashcardDeck[flashcardIndex]}
            isRevealed={isFlashcardRevealed}
            onReveal={() => setIsFlashcardRevealed((r) => !r)}
          />

          <div style={{ width: '100%', maxWidth: '560px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={flashcardIndex === 0}
              onClick={() => {
                setFlashcardIndex((i) => Math.max(0, i - 1));
                setIsFlashcardRevealed(false);
              }}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.25)',
                backgroundColor: 'rgba(255,255,255,0.1)',
                color: '#ffffff',
                fontWeight: 600,
                cursor: flashcardIndex === 0 ? 'not-allowed' : 'pointer',
                opacity: flashcardIndex === 0 ? 0.5 : 1,
              }}
            >
              ← Thẻ trước
            </button>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  void handleUpdateWordStatus(flashcardDeck[flashcardIndex], 'learning');
                  if (flashcardIndex < flashcardDeck.length - 1) {
                    setFlashcardIndex((i) => i + 1);
                    setIsFlashcardRevealed(false);
                  } else {
                    setFlashcardDeck(null);
                  }
                }}
                style={{
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#f59e0b',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Chưa thuộc
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleUpdateWordStatus(flashcardDeck[flashcardIndex], 'mastered');
                  if (flashcardIndex < flashcardDeck.length - 1) {
                    setFlashcardIndex((i) => i + 1);
                    setIsFlashcardRevealed(false);
                  } else {
                    setFlashcardDeck(null);
                  }
                }}
                style={{
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Check size={16} />
                <span>Đã thuộc</span>
              </button>
            </div>

            <button
              type="button"
              disabled={flashcardIndex >= flashcardDeck.length - 1}
              onClick={() => {
                setFlashcardIndex((i) => Math.min(flashcardDeck.length - 1, i + 1));
                setIsFlashcardRevealed(false);
              }}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.25)',
                backgroundColor: 'rgba(255,255,255,0.1)',
                color: '#ffffff',
                fontWeight: 600,
                cursor: flashcardIndex >= flashcardDeck.length - 1 ? 'not-allowed' : 'pointer',
                opacity: flashcardIndex >= flashcardDeck.length - 1 ? 0.5 : 1,
              }}
            >
              Thẻ sau →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default VocabularyBank;
