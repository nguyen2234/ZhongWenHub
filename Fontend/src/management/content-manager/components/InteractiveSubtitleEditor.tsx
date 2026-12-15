import React, { useEffect, useRef, useState } from 'react';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { parseSubtitleImport, parseYouTubeSubtitleDraft } from '../../../features/videos/services/subtitle-time';

type Segment = { order: number; startMs: number; endMs: number; chineseText: string; pinyin: string; vietnameseText: string; vocabularyId: string };
type VocabularyOption = { id: string; hanzi: string; pinyin: string; meaningVi: string };
const apiBase = ((import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1').replace(/\/+$/, '');
const fieldStyle: React.CSSProperties = { minWidth: 0, width: '100%', padding: '8px 10px', border: '1px solid #ddd3d6', borderRadius: 7, fontSize: 13, background: '#fff' };
const labelStyle: React.CSSProperties = { display: 'grid', gap: 4, minWidth: 0, fontSize: 12, fontWeight: 600, color: '#65404a' };

export const InteractiveSubtitleEditor: React.FC<{ videoId: string; sourceType: string; durationSeconds: number }> = ({ videoId, sourceType, durationSeconds }) => {
  const [segments, setSegments] = useState<Segment[]>([]);
  const [jsonInput, setJsonInput] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [focusedVocabulary, setFocusedVocabulary] = useState<number | null>(null);
  const generationRequest = useRef<AbortController | null>(null);
  const [vocabularyOptions, setVocabularyOptions] = useState<VocabularyOption[]>([]);
  const headers = (): HeadersInit => ({ 'Content-Type': 'application/json', ...(authTokenService.getAccessToken() ? { Authorization: `Bearer ${authTokenService.getAccessToken()}` } : {}) });

  useEffect(() => {
    let active = true;
    const request = new AbortController();
    setLoaded(false);
    setLoadFailed(false);
    setMessage('');
    void fetch(`${apiBase}/videos/manage/${encodeURIComponent(videoId)}/subtitles`, { headers: headers(), signal: request.signal })
      .then(async (response) => { if (!response.ok) throw new Error('Không tải được phụ đề.'); return response.json(); })
      .then((data) => { if (active) { setSegments((data ?? []).map((s: Segment) => ({ ...s, pinyin: s.pinyin ?? '', vietnameseText: s.vietnameseText ?? '', vocabularyId: s.vocabularyId ?? '' }))); setLoaded(true); } })
      .catch(() => { if (active) { setLoadFailed(true); setMessage('Không tải được phụ đề. Kiểm tra kết nối và quyền quản lý nội dung.'); } });
    void fetch(`${apiBase}/content/vocabularies?page=1&pageSize=500`, { headers: headers(), signal: request.signal })
      .then(async (response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data) => { if (active) setVocabularyOptions((Array.isArray(data) ? data : data.items ?? []).filter((v: VocabularyOption) => v.id && v.hanzi).map((v: VocabularyOption) => ({ id: v.id, hanzi: v.hanzi, pinyin: v.pinyin ?? '', meaningVi: v.meaningVi ?? '' }))); })
      .catch(() => { if (active) setVocabularyOptions([]); });
    return () => { active = false; request.abort(); generationRequest.current?.abort(); };
  }, [videoId, loadVersion]);

  const generate = async () => {
    if (!window.confirm('Gửi video YouTube công khai đến Gemini để tạo bản nháp phụ đề? Dịch vụ có thể tính phí. Bản nháp hiện tại sẽ được thay thế trên màn hình.')) return;
    setGenerating(true);
    setMessage('');
    const request = new AbortController();
    generationRequest.current = request;
    try {
      const response = await fetch(`${apiBase}/videos/manage/${encodeURIComponent(videoId)}/subtitles/generate`, { method: 'POST', headers: headers(), signal: request.signal });
      const data = await response.json().catch(() => null);
      if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      if (response.status === 403) throw new Error('Bạn không có quyền tạo phụ đề video.');
      if (response.status === 404 && !data?.message) throw new Error('Không tìm thấy API tạo phụ đề. Kiểm tra video và cập nhật, khởi động lại API.');
      if (!response.ok) throw new Error(data?.message || 'Không thể tạo phụ đề bằng AI.');
      if (!Array.isArray(data) || !data.length) throw new Error('AI không trả về phụ đề hợp lệ.');
      setSegments(data.map((s: Segment, order: number) => ({ ...s, order, vocabularyId: '' })));
      setMessage('Đã tạo bản nháp. Hãy đối chiếu với video, sửa mốc thời gian và nhấn Lưu phụ đề.');
    } catch (error) {
      if (!request.signal.aborted) setMessage(error instanceof Error && error.message !== 'Failed to fetch' ? error.message : 'Không thể kết nối để tạo phụ đề bằng AI.');
    } finally { if (!request.signal.aborted) setGenerating(false); }
  };

  const importYouTube = async () => {
    if (segments.length && !window.confirm('Nhập phụ đề YouTube sẽ thay thế bản nháp trên màn hình. Tiếp tục?')) return;
    setImporting(true);
    setMessage('');
    const request = new AbortController();
    generationRequest.current = request;
    try {
      const response = await fetch(`${apiBase}/videos/manage/${encodeURIComponent(videoId)}/subtitles/import-youtube`, { method: 'POST', headers: headers(), signal: request.signal });
      const data = await response.json().catch(() => null);
      if (response.status === 401) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      if (response.status === 403) throw new Error('Bạn không có quyền nhập phụ đề.');
      if (!response.ok) throw new Error(data?.message || 'Không thể lấy phụ đề từ YouTube.');
      setSegments(parseYouTubeSubtitleDraft(data, durationSeconds));
      setMessage('Đã nhập bản nháp từ YouTube. Hãy kiểm tra tiếng Trung, Pinyin và bổ sung nghĩa tiếng Việt trước khi lưu.');
    } catch (error) {
      if (!request.signal.aborted) setMessage(error instanceof Error && error.message !== 'Failed to fetch' ? error.message : 'Không thể kết nối để nhập phụ đề YouTube.');
    } finally { if (!request.signal.aborted) setImporting(false); }
  };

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
    if (!segments.length && !window.confirm('Lưu danh sách trống sẽ xóa toàn bộ phụ đề đã lưu. Tiếp tục?')) return;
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
    {sourceType.toLowerCase() === 'youtube' && <div style={{ padding: 12, border: '1px solid #e8dce0', borderRadius: 10, background: '#f7edf0', marginBottom: 12 }}>
      <button type="button" disabled={!loaded || busy || generating || importing} onClick={() => void importYouTube()} style={{ border: 0, borderRadius: 8, padding: '9px 14px', background: '#641c2b', color: 'white', fontWeight: 700, marginRight: 8 }}>
        {importing ? 'Đang nhập phụ đề…' : 'Nhập phụ đề từ YouTube'}
      </button>
      <p style={{ fontSize: 12, margin: '8px 0', color: '#65404a' }}>Lấy phụ đề tiếng Trung có sẵn của video đã lưu. Kiểm tra bản nháp và bổ sung nghĩa tiếng Việt trước khi lưu.</p>
      <button type="button" disabled={!loaded || busy || generating || importing || durationSeconds <= 0 || durationSeconds > 900} onClick={() => void generate()} style={{ border: 0, borderRadius: 8, padding: '9px 14px', background: '#641c2b', color: 'white', fontWeight: 700, opacity: !loaded || busy || generating || importing || durationSeconds <= 0 || durationSeconds > 900 ? 0.65 : 1 }}>
        {generating ? 'Đang nghe và tạo phụ đề…' : 'Tạo phụ đề bằng AI'}
      </button>
      <p style={{ fontSize: 12, margin: '8px 0 0', color: '#65404a' }}>Gemini phân tích video YouTube công khai đã lưu, tối đa 15 phút. Bản nháp gồm tiếng Trung, Pinyin và tiếng Việt. Kiểm tra trước khi lưu.</p>
      <p style={{ fontSize: 12, margin: '4px 0 0', color: '#65404a' }}>Thời lượng đã lưu: {durationSeconds || 0} giây. Nếu cần sửa thời lượng, hãy lưu video rồi mở lại.</p>
    </div>}
    {!loaded && !loadFailed && <p role="status">Đang tải phụ đề…</p>}
    {loadFailed && <button type="button" onClick={() => setLoadVersion((v) => v + 1)}>Thử tải lại</button>}
    <fieldset disabled={!loaded || busy || generating || importing} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
    <p style={{ fontSize: 13 }}>Thời gian tính bằng mili giây. Có thể gắn từ vựng cho từng dòng.</p>
    {segments.map((s, i) => <div key={i} style={{ display: 'grid', gap: 8, marginBottom: 10, padding: 12, border: '1px solid #e5dce0', borderRadius: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><strong>Dòng {i + 1}</strong><button type="button" onClick={() => setSegments((items) => items.filter((_, index) => index !== i))}>Xóa</button></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        <label style={labelStyle}>Bắt đầu (ms)<input style={fieldStyle} aria-label={`Bắt đầu ${i + 1}`} type="number" min="0" step="1" value={s.startMs} onChange={(e) => update(i, 'startMs', e.target.value)} /></label>
        <label style={labelStyle}>Kết thúc (ms)<input style={fieldStyle} aria-label={`Kết thúc ${i + 1}`} type="number" min="0" step="1" value={s.endMs} onChange={(e) => update(i, 'endMs', e.target.value)} /></label>
      </div>
      <label style={labelStyle}>Tiếng Trung<input style={fieldStyle} aria-label={`Tiếng Trung ${i + 1}`} value={s.chineseText} onChange={(e) => update(i, 'chineseText', e.target.value)} placeholder="中文" /></label>
      <label style={labelStyle}>Pinyin<input style={fieldStyle} aria-label={`Pinyin ${i + 1}`} value={s.pinyin} onChange={(e) => update(i, 'pinyin', e.target.value)} placeholder="Pinyin" /></label>
      <label style={labelStyle}>Tiếng Việt<input style={fieldStyle} aria-label={`Dịch nghĩa ${i + 1}`} value={s.vietnameseText} onChange={(e) => update(i, 'vietnameseText', e.target.value)} placeholder="Tiếng Việt" /></label>
      <label style={labelStyle}>Từ vựng<select style={fieldStyle} aria-label={`Từ vựng ${i + 1}`} value={s.vocabularyId} onFocus={() => setFocusedVocabulary(i)} onBlur={() => setFocusedVocabulary(null)} onChange={(e) => update(i, 'vocabularyId', e.target.value)}><option value="">Không gắn từ</option>{vocabularyOptions.filter((word) => focusedVocabulary === i || word.id === s.vocabularyId).map((word) => <option key={word.id} value={word.id}>{word.hanzi} · {word.pinyin} · {word.meaningVi}</option>)}</select></label>
    </div>)}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" onClick={() => setSegments((items) => [...items, { order: items.length, startMs: 0, endMs: 1000, chineseText: '', pinyin: '', vietnameseText: '', vocabularyId: '' }])}>Thêm dòng</button>
      <button type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu phụ đề'}</button>
      <textarea aria-label="Nhập phụ đề JSON" value={jsonInput} onChange={(e) => setJsonInput(e.target.value)} placeholder='[{"startMs":0,"endMs":2000,"chineseText":"你好"}]' />
      <button type="button" onClick={importJson}>Nhập JSON</button>
    </div>
    </fieldset>
    {message && <p role="status">{message}</p>}
  </section>;
};
