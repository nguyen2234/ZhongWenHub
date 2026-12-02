import type { ReactNode } from 'react';
import type { TableColumn } from '../../../shared/types';
import './content-studio-list.css';

type Field<T> = { label: string; render: (item: T) => ReactNode };
type Props<T> = {
  columns: TableColumn<T>[]; data: T[]; keyExtractor: (item: T) => string | number;
  onRowClick?: (item: T) => void; emptyText: string; enableMobileCards?: boolean;
  mobileTitleExtractor?: (item: T) => ReactNode; mobileSubtitleExtractor?: (item: T) => ReactNode;
  mobileBadgeExtractor?: (item: T) => ReactNode; mobileFields?: Field<T>[];
};
export function ContentStudioList<T>({ columns, data, keyExtractor, onRowClick, emptyText, mobileTitleExtractor, mobileSubtitleExtractor, mobileBadgeExtractor, mobileFields = [] }: Props<T>) {
  if (!data.length) return <div className="cs-empty" role="status"><strong>Không có kết quả</strong><p>{emptyText}</p></div>;
  return <section className="cs-list" aria-label="Danh sách học liệu">
    <div className="cs-table-scroll"><table><thead><tr>{columns.map(column => <th key={column.key} scope="col" style={{ textAlign: column.align || 'left' }}>{column.headerRender ? column.headerRender() : column.header}</th>)}</tr></thead><tbody>{data.map((item,index) => <tr key={keyExtractor(item)} tabIndex={onRowClick ? 0 : undefined} onClick={() => onRowClick?.(item)} onKeyDown={event => { if (onRowClick && (event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) { event.preventDefault(); onRowClick(item); } }}>{columns.map(column => <td key={column.key} data-label={typeof column.header === 'string' ? column.header : undefined} style={{ textAlign: column.align || 'left' }}>{column.render ? column.render(item,index) : String((item as Record<string,unknown>)[column.key] ?? '')}</td>)}</tr>)}</tbody></table></div>
    <div className="cs-mobile-list">{data.map((item,index) => <article className="cs-mobile-item" key={keyExtractor(item)}><div className="cs-mobile-head"><button type="button" onClick={() => onRowClick?.(item)}>{mobileTitleExtractor?.(item) ?? columns[0]?.render?.(item,index)}</button><span>{mobileBadgeExtractor?.(item)}</span></div>{mobileSubtitleExtractor && <div className="cs-mobile-sub">{mobileSubtitleExtractor(item)}</div>}<dl>{mobileFields.map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.render(item)}</dd></div>)}</dl><div className="cs-mobile-actions">{columns.filter(column => column.key === 'select' || column.key === 'actions').map(column => <div key={column.key}>{column.render?.(item,index)}</div>)}</div></article>)}</div>
  </section>;
}
