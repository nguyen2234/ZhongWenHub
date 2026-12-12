import React, { useEffect, useState } from 'react';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { parseSubtitleImport } from '../../../features/videos/services/subtitle-time';

type Segment = { order: number; startMs: number; endMs: number; chineseText: string; pinyin: string; vietnameseText: string; vocabularyId: string };
type VocabularyOption = { id: string; hanzi: string; pinyin: string; meaningVi: string };
const apiBase = ((import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1').replace(/\/+$/, '');

export const InteractiveSubtitleEditor: React.FC<{ videoId: string }> = ({ videoId }) => {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [jsonInput, setJsonInput] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [vocabularyOptions, setVocabularyOptions] = useState<VocabularyOption[]>([]);
  const headers = (): HeadersInit => ({ 'Content-Type': 'application/json', ...(authTokenService.getAccessToken() ? { Authorization: `Bearer ${authTokenService.getAccessToken()}` } : {}) });

  useEffect(() => {
    let active = true;
    void fetch(`${apiBase}/videos/manage/${encodeURIComponent(videoId)}/subtitles`, { headers: headers() })
      .then(async (response) => { if (!response.ok) throw new Error('Không tải được phụ đề.'); return response.json(); })
      .then((data) => { if (active) setSegments((data ?? []).map((s: Segment) => ({ ...s, pinyin: s.pinyin ?? '', vietnameseText: s.vietnameseText ?? '', vocabularyId: s.vocabularyId ?? '' }))); })
      .catch(() => { if (active) setMessage('Không tải được phụ đề. Kiểm tra quyền quản lý nội dung.'); });
    void fetch(`${apiBase}/content/vocabularies?page=1&pageSize=500`, { headers: headers() })
      .then(async (response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data) => { if (active) setVocabularyOptions((Array.isArray(data) ? data : data.items ?? []).filter((v: VocabularyOption) => v.id && v.hanzi).map((v: VocabularyOption) => ({ id: v.id, hanzi: v.hanzi, pinyin: v.pinyin ?? '', meaningVi: v.meaningVi ?? '' }))); })
      .catch(() => { if (active) setVocabularyOptions([]); });
    return () => { active = false; };
  }, [videoId]);

  const update = (index: number, field: keyof Segment, value: string) => setSegments((items) => items.map((item, i) => i === index ? { ...item, [field]: field === 'startMs' || field === 'endMs' ? Number(value) : value } : item));
  const importJson = () => {
    try {
      const parsed = parseSubtitleImport(jsonInput);
      setSegments(parsed.map((s, i) => ({ order: i, startMs: Number(s.startMs), endMs: Number(s.endMs), chineseText: String(s.chineseText ?? ''), pinyin: String(s.pinyin ?? ''), vietnameseText: String(s.vietnameseText ?? ''), vocabularyId: String(s.vocabularyId ?? '') })));
      setMessage('Đã nạp phụ đề JSON vào biểu mẫu. Nhấn Lưu phụ đề để ghi.');
    } catch { setMessage('JSON không hợp lệ. Dùng mảng các trường startMs, endMs, chineseText, pinyin, vietnameseText, vocabularyId.'); }
  };
  const save = async () => {
    if (segments.some((s) => !Number.isInteger(s.startMs) || !Number.isInteger(s.endMs) || s.startMs < 0 || s.endMs <= s.startMs || !s.chineseText.trim())) { setMessage('Kiểm tra thời gian mili giây bắt đầu/kết thúc và nội dung tiếng Trung.'); return; }
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`${apiBase}/videos/manage/${encodeURIComponent(videoId)}/subtitles`, { method: 'PUT', headers: headers(), body: JSON.stringify(segments.map((s, order) => ({ ...s, order, vocabularyId: s.vocabularyId || null }))) });
      if (!response.ok) throw new Error('Máy chủ từ chối lưu phụ đề.');
      setMessage('Đã lưu phụ đề tương tác.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Không thể lưu phụ đề.'); }
    finally { setBusy(false); }
  };

  return <section aria-label="Quản lý phụ đề tương tác" style={{ padding: 16, borderTop: '1px solid var(--border)' }}>
    <h3>Phụ đề tương tác</h3>
    <p>Nhập thời gian bắt đầu và kết thúc bằng mili giây; gắn từ vựng bằng ID hiện có.</p>
    {segments.map((s, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '90px 90px 1fr 1fr 1fr 130px auto', gap: 6, marginBottom: 8 }}>
      <input aria-label={`Bắt đầu ${i + 1}`} type="number" min="0" step="1" value={s.startMs} onChange={(e) => update(i, 'startMs', e.target.value)} />
      <input aria-label={`Kết thúc ${i + 1}`} type="number" min="0" step="1" value={s.endMs} onChange={(e) => update(i, 'endMs', e.target.value)} />
      <input aria-label={`Tiếng Trung ${i + 1}`} value={s.chineseText} onChange={(e) => update(i, 'chineseText', e.target.value)} placeholder="中文" />
      <input aria-label={`Pinyin ${i + 1}`} value={s.pinyin} onChange={(e) => update(i, 'pinyin', e.target.value)} placeholder="Pinyin" />
      <input aria-label={`Dịch nghĩa ${i + 1}`} value={s.vietnameseText} onChange={(e) => update(i, 'vietnameseText', e.target.value)} placeholder="Tiếng Việt" />
      <select aria-label={`Từ vựng ${i + 1}`} value={s.vocabularyId} onChange={(e) => update(i, 'vocabularyId', e.target.value)}><option value="">Không gắn từ</option>{vocabularyOptions.map((word) => <option key={word.id} value={word.id}>{word.hanzi} · {word.pinyin} · {word.meaningVi}</option>)}</select>
      <button type="button" onClick={() => setSegments((items) => items.filter((_, index) => index !== i))}>Xóa</button>
    </div>)}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" onClick={() => setSegments((items) => [...items, { order: items.length, startMs: 0, endMs: 1000, chineseText: '', pinyin: '', vietnameseText: '', vocabularyId: '' }])}>Thêm dòng</button>
      <button type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu phụ đề'}</button>
      <textarea aria-label="Nhập phụ đề JSON" value={jsonInput} onChange={(e) => setJsonInput(e.target.value)} placeholder='[{"startMs":0,"endMs":2000,"chineseText":"你好"}]' />
      <button type="button" onClick={importJson}>Nhập JSON</button>
    </div>
    {message && <p role="status">{message}</p>}
  </section>;
};
