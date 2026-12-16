import './content-studio-workflow.css';
import React, { useState } from 'react';
import { normalizeParsedPayload } from '../services/question-import';
import { Upload, X, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import {
  questionBankService,
  type ImportQuestionsResult,
} from '../services/question-bank.service';

export interface QuestionBankImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

export const QuestionBankImportModal: React.FC<QuestionBankImportModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const [rawContent, setRawContent] = useState('');
  const [sourceId, setSourceId] = useState('cms-bulk-import');
  const [sourceLicense, setSourceLicense] = useState('INTERNAL_AUTHORED');
  const [previewResult, setPreviewResult] = useState<ImportQuestionsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawContent(String(reader.result || ''));
      setPreviewResult(null);
      setError(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const loadBundledPractice = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const bundle = await questionBankService.getBundledPracticeContent();
      setRawContent(JSON.stringify(bundle.items, null, 2));
      setPreviewResult(null);
    } catch (err: any) {
      setError(err?.message || 'Không tải được bộ bài luyện tập có sẵn.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const runImport = async (dryRun: boolean) => {
    setError(null);
    setIsSubmitting(true);
    try {
      const items = normalizeParsedPayload(rawContent, sourceId, sourceLicense);
      if (items.length === 0) {
        setError('Không đọc được câu hỏi hợp lệ từ JSON hoặc CSV.');
        setIsSubmitting(false);
        return;
      }
      const res = await questionBankService.importQuestions(items, {
        defaultSourceId: sourceId,
        defaultSourceLicense: sourceLicense,
        dryRun,
      });
      setPreviewResult(res);
      if (!dryRun && res.importedCount > 0) {
        onImported();
      }
    } catch (err: any) {
      setError(err?.message || 'Lỗi xử lý dữ liệu import câu hỏi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="cs-workflow-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="cs-workflow-dialog"
        aria-label="Import câu hỏi JSON/CSV"
      >
        <header className="cs-workflow-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileSpreadsheet size={18} color="var(--primary)" />
            <h3 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 700 }}>
              Import Câu hỏi hàng loạt (JSON / CSV)
            </h3>
          </div>
          <button type="button" className="ds-btn ds-btn-ghost" onClick={onClose} style={{ padding: '4px' }}>
            <X size={18} />
          </button>
        </header>

        <div className="cs-workflow-notice">
          Mọi câu hỏi import đều đi qua bước chuẩn hóa NFKC, kiểm tra trùng lặp SHA-256 và luôn ở trạng thái{' '}
          <strong>DRAFT / PENDING_REVIEW</strong> để giảng viên kiểm duyệt trước khi xuất bản.
        </div>

        <section className="cs-workflow-section"><h4>Nguồn và bản quyền</h4>
        <div className="cs-form-grid">
          <label style={{ fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontWeight: 600 }}>Nguồn (SourceId)</span>
            <input
              className="ds-input"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder="vd: InAnskr/HSK4Level-Test"
            />
          </label>
          <label style={{ fontSize: 'var(--text-xs)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontWeight: 600 }}>Bản quyền (License)</span>
            <input
              className="ds-input"
              value={sourceLicense}
              onChange={(e) => setSourceLicense(e.target.value)}
              placeholder="vd: INTERNAL_AUTHORED, MIT, CC-BY-NC-SA-4.0"
            />
          </label>
        </div>

        </section>
        <section className="cs-workflow-section"><h4>Dữ liệu nhập</h4>
        <div className="cs-workflow-upload">
          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>Dán nội dung JSON/CSV hoặc tải tệp lên:</span>
          <button type="button" className="ds-btn ds-btn-secondary" disabled={isSubmitting} onClick={() => void loadBundledPractice()}>
            Tải bộ bài HSK 1–4 có sẵn
          </button>
          <label className="ds-btn ds-btn-secondary" style={{ cursor: 'pointer', fontSize: '12px' }}>
            <Upload size={14} />
            <span>Chọn file .json / .csv</span>
            <input type="file" accept=".json,.csv,.txt" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
        </div>

        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
          Bộ có sẵn gồm bài nối cặp, nghe điền từ, nghe sắp xếp và đọc điền cho HSK 1–4.
          Sau khi nhập, lọc theo dạng bài để kiểm tra nội dung và audio, rồi duyệt và xuất bản.
        </p>

        <textarea
          className="ds-input"
          rows={8}
          value={rawContent}
          onChange={(e) => {
            setRawContent(e.target.value);
            setPreviewResult(null);
          }}
          placeholder={`[{"type":"multiple-choice","skill":"vocabulary","hskLevel":1,"difficulty":"EASY","title":"Nghĩa của 你好","instruction":"Chọn nghĩa đúng","promptHanzi":"你好","options":["Xin chào","Tạm biệt","Cảm ơn","Xin lỗi"],"correctOptionIndex":0,"correctAnswer":"Xin chào"}]`}
          style={{ fontFamily: 'monospace', fontSize: '12px', resize: 'vertical' }}
        />

        </section>
        {error && (
          <div role="alert" style={{ color: '#DC2626', fontSize: 'var(--text-xs)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        {previewResult && (
          <section className="cs-workflow-result" role="status">
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: '#F0FDF4',
              border: '1px solid #BBF7D0',
              fontSize: 'var(--text-xs)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <div style={{ fontWeight: 700, color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={15} />
              <span>
                {previewResult.dryRun ? 'Kết quả kiểm tra thử (Dry-run):' : 'Import thành công vào hàng đợi duyệt:'}
              </span>
            </div>
            <div>
              Tổng nhận: <strong>{previewResult.totalReceived}</strong> • Hợp lệ{' '}
              {previewResult.dryRun ? 'sẵn sàng nhập' : 'đã nhập'}: <strong>{previewResult.importedCount}</strong> • Bỏ
              qua trùng: <strong>{previewResult.duplicateSkippedCount}</strong> • Từ chối:{' '}
              <strong>{previewResult.rejectedCount}</strong>
            </div>
            {!previewResult.dryRun && previewResult.importedCount > 0 && (
              <div>Đóng cửa sổ này để tìm câu hỏi mới, kiểm tra, duyệt và xuất bản.</div>
            )}
            {previewResult.rejections.slice(0, 4).map((r) => (
              <div key={r.index} style={{ color: '#B91C1C' }}>
                Dòng #{r.index + 1} ({r.title || 'Không tiêu đề'}): {r.reason}
              </div>
            ))}
          </div>
          </section>
        )}

        <div className="cs-workflow-footer">
          <button type="button" className="ds-btn ds-btn-ghost" onClick={onClose}>
            Đóng
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            disabled={isSubmitting || !rawContent.trim()}
            onClick={() => runImport(true)}
          >
            Kiểm tra hợp lệ
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-primary"
            disabled={isSubmitting || !rawContent.trim()}
            onClick={() => runImport(false)}
          >
            {isSubmitting ? 'Đang nhập...' : 'Xác nhận Import (DRAFT)'}
          </button>
        </div>
      </div>
    </div>
  );
};

