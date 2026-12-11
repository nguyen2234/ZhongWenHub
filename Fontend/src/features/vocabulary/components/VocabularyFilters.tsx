import React from 'react';
import { Bookmark, Search, X } from 'lucide-react';
import type { HSKLevelNumber, VocabularyFilterOptions } from '../types';

interface VocabularyFiltersProps {
  filters: VocabularyFilterOptions;
  onChange: (updated: Partial<VocabularyFilterOptions>) => void;
  counts: { total: number; saved: number; learning: number; mastered: number };
}

const hskOptions: (HSKLevelNumber | 'all')[] = ['all', 1, 2, 3, 4, 5, 6];
const statusOptions: { id: VocabularyFilterOptions['status']; label: string; count: keyof VocabularyFiltersProps['counts'] }[] = [
  { id: 'all', label: 'Toàn bộ', count: 'total' },
  { id: 'saved', label: 'Đã lưu', count: 'saved' },
  { id: 'learning', label: 'Đang học', count: 'learning' },
  { id: 'mastered', label: 'Đã thuộc', count: 'mastered' },
];

export const VocabularyFilters: React.FC<VocabularyFiltersProps> = ({ filters, onChange, counts }) => (
  <section className="vocab-filters" aria-label="Tìm kiếm và lọc từ vựng">
    <label className="vocab-search">
      <Search size={19} aria-hidden="true" />
      <span className="sr-only">Tìm từ vựng</span>
      <input
        value={filters.searchQuery}
        onChange={(event) => onChange({ searchQuery: event.target.value })}
        placeholder="Tìm chữ Hán, Pinyin hoặc nghĩa tiếng Việt"
      />
      {filters.searchQuery && <button type="button" aria-label="Xóa từ khóa" onClick={() => onChange({ searchQuery: '' })}><X size={17} /></button>}
    </label>

    <div className="vocab-filter-row">
      <div className="vocab-status-tabs" role="group" aria-label="Lọc theo trạng thái ghi nhớ">
        {statusOptions.map(({ id, label, count }) => (
          <button key={id} type="button" aria-pressed={filters.status === id} className={filters.status === id ? 'is-active' : ''} onClick={() => onChange({ status: id })}>
            {id === 'saved' && <Bookmark size={14} />}{label}<span>{counts[count]}</span>
          </button>
        ))}
      </div>
      <label className="vocab-hsk-select">
        <span>Cấp độ</span>
        <select value={filters.hskLevel} onChange={(event) => onChange({ hskLevel: event.target.value === 'all' ? 'all' : Number(event.target.value) as HSKLevelNumber })}>
          {hskOptions.map((level) => <option key={level} value={level}>{level === 'all' ? 'Tất cả HSK' : `HSK ${level}`}</option>)}
        </select>
      </label>
    </div>
  </section>
);
