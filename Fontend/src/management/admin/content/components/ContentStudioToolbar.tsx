import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { TableToolbarProps } from '../../../shared/components/TableToolbar';
import './content-studio.css';

export function ContentStudioToolbar({ searchQuery = '', onSearchChange, searchPlaceholder = 'Tìm trong kho học liệu', debounceMs = 250, filterActions, rightActions }: TableToolbarProps) {
  const [query, setQuery] = useState(searchQuery);
  useEffect(() => setQuery(searchQuery), [searchQuery]);
  useEffect(() => {
    if (!onSearchChange || query === searchQuery) return;
    const timer = window.setTimeout(() => onSearchChange(query), debounceMs);
    return () => window.clearTimeout(timer);
  }, [query, searchQuery, debounceMs, onSearchChange]);
  return <section className="cs-toolbar" aria-label="Tìm kiếm và bộ lọc"><div className="cs-toolbar-main">{onSearchChange && <label className="cs-search"><Search size={16} aria-hidden="true"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder}/>{query && <button type="button" onClick={() => {setQuery('');onSearchChange('');}} aria-label="Xóa tìm kiếm"><X size={15}/></button>}</label>}<div className="cs-filters">{filterActions}</div></div>{rightActions && <div className="cs-toolbar-actions">{rightActions}</div>}</section>;
}
