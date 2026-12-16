import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, LoaderCircle, Search, Upload, X } from 'lucide-react';
import { httpClient } from '../../../../../core/api/client/http-client';
import './audio-asset-field.css';

type AudioKind = 'dialogue' | 'listening' | 'vocabulary';

interface AudioAssetFieldProps {
  value?: string;
  hskLevel?: number;
  kind: AudioKind;
  onChange: (value: string) => void;
}

interface AudioUploadResult {
  publicUrl: string;
  uploadId?: string;
}

interface AudioLibraryAsset {
  uploadId: string;
  publicUrl: string;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  createdAt: string;
  status: string;
}

const lessonCounts: Record<number, number> = { 1: 15, 2: 15, 3: 20, 4: 20 };

function resolveAudioUrl(value: string): string {
  if (!value.startsWith('/audio/')) return value;
  const base = import.meta.env.BASE_URL || '/';
  return `${base.replace(/\/$/, '')}${value}`;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AudioAssetField: React.FC<AudioAssetFieldProps> = ({ value = '', hskLevel, kind, onChange }) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const requestSequence = useRef(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isLibraryLoading, setIsLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [assets, setAssets] = useState<AudioLibraryAsset[]>([]);
  const canUseHskAudioLibrary = Boolean(hskLevel && hskLevel >= 1 && hskLevel <= 4);

  const catalog = useMemo(() => {
    if (!hskLevel || !lessonCounts[hskLevel] || kind === 'vocabulary') return [];
    const suffix = kind === 'dialogue' ? 'dialogue' : 'listening';
    const title = kind === 'dialogue' ? 'Hội thoại' : 'Bài nghe';
    return Array.from({ length: lessonCounts[hskLevel] }, (_, index) => {
      const lesson = index + 1;
      return {
        url: `/audio/hsk${hskLevel}/les${lesson}_${suffix}.mp3`,
        label: `HSK ${hskLevel} · Bài ${lesson} · ${title}`,
      };
    });
  }, [hskLevel, kind]);

  useEffect(() => {
    if (!isLibraryOpen || !canUseHskAudioLibrary) return;
    const sequence = ++requestSequence.current;
    const timer = window.setTimeout(async () => {
      setIsLibraryLoading(true);
      setLibraryError('');
      try {
        const result = await httpClient.get<AudioLibraryAsset[]>('/videos/manage/audio-library', {
          params: { search: search.trim() || undefined, limit: 50 },
        });
        if (requestSequence.current === sequence) setAssets(Array.isArray(result) ? result : []);
      } catch (loadError) {
        if (requestSequence.current === sequence) {
          setLibraryError(loadError instanceof Error ? loadError.message : 'Không thể tải thư viện audio.');
        }
      } finally {
        if (requestSequence.current === sequence) setIsLibraryLoading(false);
      }
    }, search.trim() ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [canUseHskAudioLibrary, isLibraryOpen, search]);

  const handleUpload = async (file?: File) => {
    if (!file) return;
    setError('');
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const result = await httpClient.post<AudioUploadResult>('/videos/manage/upload-audio', formData);
      onChange(result.publicUrl);
      if (canUseHskAudioLibrary) {
        setIsLibraryOpen(true);
        setSearch('');
        setAssets((current) => [{
          uploadId: result.uploadId || result.publicUrl,
          publicUrl: result.publicUrl,
          fileName: file.name,
          contentType: file.type || 'audio/mpeg',
          fileSizeBytes: file.size,
          createdAt: new Date().toISOString(),
          status: 'Completed',
        }, ...current.filter((asset) => asset.publicUrl !== result.publicUrl)]);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Không thể tải audio lên.');
    } finally {
      setIsUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <div className="lcm-audio-field">
      <div className="lcm-audio-controls">
        <input
          type="url"
          className="lcm-form-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={kind === 'vocabulary' ? 'URL audio phát âm từ vựng' : 'URL audio hoặc chọn từ thư viện HSK'}
          aria-label="Đường dẫn audio"
        />
        {kind !== 'vocabulary' && (
          <select
            className="lcm-form-input lcm-audio-library"
            value={catalog.some((item) => item.url === value) ? value : ''}
            onChange={(event) => event.target.value && onChange(event.target.value)}
            disabled={catalog.length === 0}
            aria-label="Chọn audio có sẵn"
          >
            <option value="">{hskLevel ? `Chọn audio HSK ${hskLevel}…` : 'Không xác định cấp HSK'}</option>
            {catalog.map((item) => <option key={item.url} value={item.url}>{item.label}</option>)}
          </select>
        )}
        {canUseHskAudioLibrary && (
          <button
            type="button"
            className="ds-btn ds-btn-outline ds-btn-sm"
            onClick={() => setIsLibraryOpen((open) => !open)}
            aria-expanded={isLibraryOpen}
          >
            <AudioLines size={14} /> {isLibraryOpen ? 'Đóng thư viện' : 'Thư viện audio'}
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept=".mp3,.wav,.ogg,.m4a,.flac,audio/*"
          hidden
          onChange={(event) => void handleUpload(event.target.files?.[0])}
        />
        <button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => fileInput.current?.click()} disabled={isUploading}>
          {isUploading ? <LoaderCircle size={14} className="lcm-audio-spinner" /> : <Upload size={14} />}
          {isUploading ? 'Đang tải…' : 'Tải audio'}
        </button>
        {value && <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => onChange('')} aria-label="Gỡ audio"><X size={15} /></button>}
      </div>
      {kind !== 'vocabulary' && catalog.length === 0 && <small className="lcm-audio-note">Audio có sẵn theo bài học chỉ áp dụng cho HSK 1–4.</small>}
      {error && <small className="lcm-audio-error" role="alert">{error}</small>}

      {isLibraryOpen && canUseHskAudioLibrary && (
        <section className="lcm-audio-library-panel" aria-label="Thư viện audio đã tải lên">
          <div className="lcm-audio-library-heading">
            <div>
              <strong>Audio đã tải lên</strong>
              <small>Chọn lại file để gắn vào nội dung HSK {hskLevel}.</small>
            </div>
            <span>HSK 1–4</span>
          </div>
          <label className="lcm-audio-library-search">
            <Search size={15} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm theo tên hoặc đường dẫn file…"
              aria-label="Tìm audio đã tải lên"
            />
          </label>
          {isLibraryLoading ? (
            <p className="lcm-audio-library-state"><LoaderCircle size={15} className="lcm-audio-spinner" /> Đang tải thư viện…</p>
          ) : libraryError ? (
            <p className="lcm-audio-error" role="alert">{libraryError}</p>
          ) : assets.length === 0 ? (
            <p className="lcm-audio-library-state">Chưa có audio phù hợp. Tải file lên để dùng lại tại đây.</p>
          ) : (
            <div className="lcm-audio-library-list">
              {assets.map((asset) => (
                <article className={`lcm-audio-library-item${value === asset.publicUrl ? ' is-selected' : ''}`} key={asset.uploadId}>
                  <div className="lcm-audio-library-item-info">
                    <strong title={asset.fileName}>{asset.fileName}</strong>
                    <small>{formatFileSize(asset.fileSizeBytes)}{asset.createdAt ? ` · ${new Date(asset.createdAt).toLocaleDateString()}` : ''}</small>
                    <audio controls preload="none" src={resolveAudioUrl(asset.publicUrl)} aria-label={`Nghe thử ${asset.fileName}`} />
                  </div>
                  <button
                    type="button"
                    className={value === asset.publicUrl ? 'ds-btn ds-btn-primary ds-btn-sm' : 'ds-btn ds-btn-outline ds-btn-sm'}
                    onClick={() => onChange(asset.publicUrl)}
                  >
                    {value === asset.publicUrl ? 'Đang dùng' : 'Chọn audio'}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {value ? (
        <audio className="lcm-audio-preview" controls preload="none" src={resolveAudioUrl(value)}>
          Trình duyệt không hỗ trợ phát audio.
        </audio>
      ) : (
        <small className="lcm-audio-note"><AudioLines size={13} /> Chưa gắn audio</small>
      )}
    </div>
  );
};
