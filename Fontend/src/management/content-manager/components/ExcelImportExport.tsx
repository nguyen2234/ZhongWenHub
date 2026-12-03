import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { excelIoService, type DuplicateStrategy, type ExcelExportFilter, type ExcelImportPreview, type ExcelModule } from '../services/excel-io.service';
import './excel-import-export.css';

const MODULE_LABELS: Record<ExcelModule, string> = {
  vocabularies: 'Từ vựng', grammar: 'Ngữ pháp', 'question-bank': 'Ngân hàng câu hỏi', lessons: 'Bài học',
  curriculum: 'Giáo trình', exams: 'Đề thi', moderation: 'Học liệu', 'quality-metrics': 'Chỉ số chất lượng',
};
const IMPORTABLE = new Set<ExcelModule>(['vocabularies', 'grammar', 'question-bank', 'lessons']);
type ImportState = { kind: 'idle' } | { kind: 'preview'; data: ExcelImportPreview } | { kind: 'done'; created: number; updated: number; skipped: number };

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ExcelImportExport: React.FC<{ module: ExcelModule; filters?: ExcelExportFilter; selectedIds?: string[] }> = ({ module, filters, selectedIds }) => {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'import' | 'export'>(IMPORTABLE.has(module) ? 'import' : 'export');
  const [file, setFile] = useState<File | null>(null);
  const [strategy, setStrategy] = useState<DuplicateStrategy>('SKIP');
  const [preview, setPreview] = useState<ImportState>({ kind: 'idle' });
  const [exportFilter, setExportFilter] = useState<ExcelExportFilter>({});
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const begin = () => { setOpen(true); setTab(IMPORTABLE.has(module) ? 'import' : 'export'); setError(''); setPreview({ kind: 'idle' }); setFile(null); };
  const close = () => { if (!busy) setOpen(false); };
  const handleFile = (candidate?: File) => {
    setError(''); setPreview({ kind: 'idle' });
    if (!candidate) { setFile(null); return; }
    if (!candidate.name.toLowerCase().endsWith('.xlsx')) { setFile(null); setError('Chỉ hỗ trợ tệp Excel .xlsx.'); return; }
    if (candidate.size > 10 * 1024 * 1024) { setFile(null); setError('Tệp vượt quá giới hạn 10 MB.'); return; }
    setFile(candidate);
  };
  const runPreview = async () => {
    if (!file) return;
    setBusy(true); setError('');
    try { setPreview({ kind: 'preview', data: await excelIoService.previewImport(module, file, strategy) }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể xem trước tệp.'); }
    finally { setBusy(false); }
  };
  const confirm = async () => {
    if (preview.kind !== 'preview' || !preview.data.canConfirm) return;
    setBusy(true); setError('');
    try {
      const result = await excelIoService.confirmImport(module, preview.data.previewToken, strategy);
      setPreview({ kind: 'done', created: result.createdCount, updated: result.updatedCount, skipped: result.skippedCount });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể xác nhận nhập dữ liệu. Phiên xem trước có thể đã hết hạn; hãy xem trước lại.'); }
    finally { setBusy(false); }
  };
  const downloadErrorWorkbook = () => {
    if (preview.kind !== 'preview' || !preview.data.errorWorkbookBase64) return;
    const binary = atob(preview.data.errorWorkbookBase64); const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    saveBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${module}-errors.xlsx`);
  };
  const downloadTemplate = async () => {
    setBusy(true); setError('');
    try { saveBlob(await excelIoService.downloadTemplate(module), `${module}-template.xlsx`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể tải mẫu Excel.'); }
    finally { setBusy(false); }
  };
  const exportData = async () => {
    setBusy(true); setError('');
    try {
      const blob = await excelIoService.exportFile(module, { ...filters, ...exportFilter, selectedIds: selectedIds ?? filters?.selectedIds }, selectedOnly);
      saveBlob(blob, `zhongwenhub-${module}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể xuất Excel.'); }
    finally { setBusy(false); }
  };

  if (!location.pathname.startsWith('/management/content-manager/')) return null;

  return <>
    <div className="cm-excel-actions">
      {IMPORTABLE.has(module) && <button type="button" className="cm-btn cm-btn-outline" onClick={downloadTemplate} disabled={busy}><Download size={15} /> Mẫu Excel</button>}
      <button type="button" className="cm-btn cm-btn-outline" onClick={begin}><FileSpreadsheet size={15} /> Nhập / Xuất</button>
    </div>
    {open && <div className="cm-excel-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="cm-excel-dialog" role="dialog" aria-modal="true" aria-labelledby="cm-excel-title">
        <header className="cm-excel-dialog-head"><div><span className="cm-section-kicker">QUẢN LÝ TỆP</span><h2 id="cm-excel-title">Excel · {MODULE_LABELS[module]}</h2><p>Nhập dữ liệu qua bước xem trước; tệp xuất tuân theo bộ lọc đã chọn.</p></div><button type="button" className="cm-excel-close" onClick={close} aria-label="Đóng" disabled={busy}><X size={19} /></button></header>
        <div className="cm-excel-tabs" role="tablist" aria-label="Thao tác Excel">
          {IMPORTABLE.has(module) && <button type="button" role="tab" aria-selected={tab === 'import'} className={tab === 'import' ? 'is-active' : ''} onClick={() => { setTab('import'); setError(''); }}>Nhập dữ liệu</button>}
          <button type="button" role="tab" aria-selected={tab === 'export'} className={tab === 'export' ? 'is-active' : ''} onClick={() => { setTab('export'); setError(''); }}>Xuất dữ liệu</button>
        </div>
        {error && <div className="cm-excel-error" role="alert">{error}</div>}
        {tab === 'import' && IMPORTABLE.has(module) ? <div className="cm-excel-body">
          {preview.kind === 'done' ? <div className="cm-excel-success" role="status"><strong>Đã nhập dữ liệu thành công</strong><p>{preview.created} tạo mới · {preview.updated} cập nhật · {preview.skipped} bỏ qua. Trạng thái mặc định: bản nháp.</p></div> : <>
            <label className="cm-excel-field">Tệp .xlsx (tối đa 10 MB)<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => handleFile(event.currentTarget.files?.[0])} disabled={busy} /></label>
            <label className="cm-excel-field">Xử lý dữ liệu trùng<select value={strategy} onChange={(event) => { setStrategy(event.target.value as DuplicateStrategy); setPreview({ kind: 'idle' }); }} disabled={busy}><option value="SKIP">Bỏ qua dữ liệu trùng</option><option value="UPDATE">Cập nhật dữ liệu trùng</option></select></label>
            <div className="cm-excel-note">Bước xem trước không ghi dữ liệu. Phiên xem trước gắn với tài khoản hiện tại, dùng một lần và có thời hạn 15 phút.</div>
            <button type="button" className="cm-btn cm-btn-primary" onClick={runPreview} disabled={!file || busy}><Upload size={15} /> {busy ? 'Đang xử lý…' : 'Xem trước dữ liệu'}</button>
            {preview.kind === 'preview' && <div className="cm-excel-preview" aria-live="polite">
              <div className="cm-excel-counts"><span>{preview.data.totalRows} dòng</span><span>{preview.data.createCount} tạo mới</span><span>{preview.data.updateCount} cập nhật</span><span>{preview.data.skipCount} bỏ qua</span><span className={preview.data.errorCount ? 'has-errors' : ''}>{preview.data.errorCount} lỗi</span></div>
              {preview.data.rows.length > 0 && <div className="cm-excel-rows"><table><thead><tr><th>Dòng</th><th>Thao tác</th><th>Nội dung</th><th>Kiểm tra</th></tr></thead><tbody>{preview.data.rows.slice(0, 100).map((row) => <tr key={`${row.rowNumber}-${row.keySummary}`}><td>{row.rowNumber}</td><td>{row.action}</td><td>{row.keySummary}</td><td>{row.errors?.join(' · ') || '—'}</td></tr>)}</tbody></table></div>}
              {preview.data.rows.length > 100 && <p className="cm-excel-note">Hiển thị 100 dòng đầu trong tổng số {preview.data.rows.length} dòng.</p>}
              {preview.data.errorWorkbookBase64 && <button type="button" className="cm-btn cm-btn-outline" onClick={downloadErrorWorkbook}><Download size={14} /> Tải tệp dòng lỗi</button>}
              <button type="button" className="cm-btn cm-btn-primary" onClick={confirm} disabled={!preview.data.canConfirm || busy}>{busy ? 'Đang nhập…' : 'Xác nhận nhập'}</button>
              {!preview.data.canConfirm && <p className="cm-excel-note">Sửa các lỗi trên tệp nguồn rồi tải lên xem trước lại để xác nhận.</p>}
            </div>}
          </>}
        </div> : <div className="cm-excel-body">
          <div className="cm-excel-filter-grid">
            <label className="cm-excel-field">Tìm kiếm<input value={exportFilter.search ?? ''} onChange={(event) => setExportFilter((current) => ({ ...current, search: event.target.value }))} placeholder="Từ khóa" /></label>
            <label className="cm-excel-field">HSK<select value={exportFilter.hskLevel ?? ''} onChange={(event) => setExportFilter((current) => ({ ...current, hskLevel: event.target.value ? Number(event.target.value) : undefined }))}><option value="">Tất cả cấp độ</option>{[1,2,3,4,5,6].map((level) => <option key={level} value={level}>HSK {level}</option>)}</select></label>
            <label className="cm-excel-field">Trạng thái<input value={exportFilter.status ?? ''} onChange={(event) => setExportFilter((current) => ({ ...current, status: event.target.value || undefined }))} placeholder="Tất cả trạng thái" /></label>
            <label className="cm-excel-field">Từ ngày<input type="date" value={exportFilter.from?.slice(0,10) ?? ''} onChange={(event) => setExportFilter((current) => ({ ...current, from: event.target.value ? `${event.target.value}T00:00:00.000Z` : undefined }))} /></label>
            <label className="cm-excel-field">Đến ngày<input type="date" value={exportFilter.to?.slice(0,10) ?? ''} onChange={(event) => setExportFilter((current) => ({ ...current, to: event.target.value ? `${event.target.value}T23:59:59.999Z` : undefined }))} /></label>
          </div>
          {!!selectedIds?.length && <label className="cm-excel-check"><input type="checkbox" checked={selectedOnly} onChange={(event) => setSelectedOnly(event.target.checked)} /> Chỉ xuất {selectedIds.length} mục đã chọn</label>}
          <div className="cm-excel-note">{selectedOnly ? 'Chỉ xuất các mục đã chọn.' : 'Xuất tất cả mục phù hợp với bộ lọc, không giới hạn theo trang hiện tại.'}</div>
          <button type="button" className="cm-btn cm-btn-primary" onClick={exportData} disabled={busy}><Download size={15} /> {busy ? 'Đang tạo tệp…' : 'Tải tệp Excel'}</button>
        </div>}
      </section>
    </div>}
  </>;
};
