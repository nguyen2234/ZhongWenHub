import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutDashboard,
  BookOpen,
  GraduationCap,
  ClipboardList,
  Languages,
  BookText,
  Dumbbell,
  Users,
  CheckCircle2,
  Sparkles,
  BrainCircuit,
  User,
  Settings,
  X,
  ArrowRight,
  Film,
  Loader2,
  AlertCircle,
  Package,
  MessageSquare,
} from 'lucide-react';
import { defaultApiConfig } from '../../core/api/client/api-config';
import { authTokenService } from '../../core/api/client/auth-token.service';

const getApiUrl = (path: string) =>
  `${defaultApiConfig.baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`;

export interface StudentSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SearchItem {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  path: string;
  icon: React.ElementType;
  badge?: string;
}

const QUICK_NAV_ITEMS: SearchItem[] = [
  { id: 'nav-dashboard', title: 'Dashboard Học tập', category: 'Tổng quan', path: '/dashboard', icon: LayoutDashboard },
  { id: 'nav-path', title: 'Lộ trình học tập & Giáo trình HSK', category: 'Học tập', path: '/learning-path', icon: BookOpen },
  { id: 'nav-vocab', title: 'Kho từ vựng & Flashcard', category: 'Học tập', path: '/vocabulary', icon: Languages },
  { id: 'nav-grammar', title: 'Ngữ pháp HSK cấu trúc & ví dụ', category: 'Học tập', path: '/grammar', icon: BookText },
  { id: 'nav-practice', title: 'Bài tập luyện tiếng Trung', category: 'Luyện tập', path: '/practice', icon: Dumbbell },
  { id: 'nav-mock', title: 'Thi thử HSK Chuẩn hóa', category: 'Luyện tập', path: '/mock-exams', icon: GraduationCap, badge: 'HSK 1-6' },
  { id: 'nav-videos', title: 'Học qua Video song ngữ', category: 'Học tập', path: '/videos', icon: Film },
  { id: 'nav-classes', title: 'Lớp học của tôi', category: 'Học cùng giáo viên', path: '/classes', icon: Users },
  { id: 'nav-packages', title: 'Đăng ký lớp học & Gói dạy học', category: 'Học cùng giáo viên', path: '/packages', icon: Package },
  { id: 'nav-homework', title: 'Bài tập được giao', category: 'Học cùng giáo viên', path: '/homework', icon: ClipboardList },
  { id: 'nav-results', title: 'Kết quả học tập & Nhận xét', category: 'Học cùng giáo viên', path: '/learning-results', icon: CheckCircle2 },
  { id: 'nav-conversation', title: 'Hội thoại giao tiếp AI', category: 'Luyện tập', path: '/conversation', icon: MessageSquare },
  { id: 'nav-aitutor', title: 'AI Tutor & Phòng nói AI Live', category: 'Trợ lý AI', path: '/ai-tutor', icon: Sparkles, badge: 'AI' },
  { id: 'nav-diagnostic', title: 'Kiểm tra đầu vào (Placement Test)', category: 'Trợ lý AI', path: '/diagnostic-assessment', icon: BrainCircuit },
  { id: 'nav-profile', title: 'Hồ sơ học viên', category: 'Cá nhân', path: '/profile', icon: User },
  { id: 'nav-settings', title: 'Cài đặt hệ thống', category: 'Cá nhân', path: '/settings', icon: Settings },
];

export const StudentSearchModal: React.FC<StudentSearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<SearchItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const executeRemoteSearch = useCallback(async (trimmedQuery: string, signal: AbortSignal) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const encoded = encodeURIComponent(trimmedQuery);
      const token = authTokenService.getAccessToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const [lessonsRes, vocabRes, packagesRes] = await Promise.all([
        fetch(getApiUrl(`/content/lessons?search=${encoded}&publishedOnly=true&pageSize=5`), { headers, signal }),
        fetch(getApiUrl(`/content/vocabularies?search=${encoded}&publishedOnly=true&pageSize=5`), { headers, signal }),
        fetch(getApiUrl('/teacher/packages/published'), { headers, signal }),
      ]);

      if (signal.aborted) return;

      if (!lessonsRes.ok && !vocabRes.ok) {
        throw new Error('Không thể tải kết quả tìm kiếm từ máy chủ.');
      }

      const nextItems: SearchItem[] = [];

      if (lessonsRes.ok) {
        const lessonsPayload = await lessonsRes.json();
        const lessonRows = Array.isArray(lessonsPayload?.items)
          ? lessonsPayload.items
          : Array.isArray(lessonsPayload)
            ? lessonsPayload
            : [];
        for (const l of lessonRows.slice(0, 5)) {
          nextItems.push({
            id: `lesson-${l.id}`,
            title: l.titleZh ? `${l.titleZh} — ${l.titleVi || ''}`.trim() : l.titleVi || `Bài ${l.lessonNumber}`,
            subtitle: `Bài học HSK ${l.hskLevel || ''}`.trim(),
            category: 'Bài học',
            path: `/lesson?id=${l.id}`,
            icon: GraduationCap,
            badge: 'Bài học',
          });
        }
      }

      if (vocabRes.ok) {
        const vocabPayload = await vocabRes.json();
        const vocabRows = Array.isArray(vocabPayload?.items)
          ? vocabPayload.items
          : Array.isArray(vocabPayload)
            ? vocabPayload
            : [];
        for (const v of vocabRows.slice(0, 5)) {
          nextItems.push({
            id: `vocab-${v.id}`,
            title: `${v.hanzi || ''} (${v.pinyin || ''}) — ${v.meaningVi || ''}`.trim(),
            subtitle: `Từ vựng HSK ${v.hskLevel || 1}`,
            category: 'Từ vựng',
            path: `/vocabulary?search=${encodeURIComponent(v.hanzi || trimmedQuery)}`,
            icon: Languages,
            badge: `HSK ${v.hskLevel || 1}`,
          });
        }
      }

      if (packagesRes.ok) {
        const pkgRows = await packagesRes.json();
        const list = Array.isArray(pkgRows) ? pkgRows : [];
        const qLower = trimmedQuery.toLowerCase();
        for (const p of list.filter((x: any) =>
          String(x.title || '').toLowerCase().includes(qLower) ||
          String(x.description || '').toLowerCase().includes(qLower) ||
          String(x.teacherName || '').toLowerCase().includes(qLower)
        ).slice(0, 3)) {
          nextItems.push({
            id: `pkg-${p.id}`,
            title: p.title,
            subtitle: `Giảng viên: ${p.teacherName || 'Trung tâm'}`,
            category: 'Gói dạy học',
            path: '/packages',
            icon: Package,
            badge: 'Lớp học',
          });
        }
      }

      if (!signal.aborted) {
        setRemoteResults(nextItems);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || signal.aborted) return;
      setErrorMsg(err?.message || 'Lỗi kết nối khi tìm kiếm.');
      setRemoteResults([]);
    } finally {
      if (!signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void executeRemoteSearch(trimmed, controller.signal);
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, query, retryToken, executeRemoteSearch]);

  if (!isOpen) return null;

  const trimmedLower = query.trim().toLowerCase();
  const quickMatches = QUICK_NAV_ITEMS.filter(
    (item) =>
      !trimmedLower ||
      item.title.toLowerCase().includes(trimmedLower) ||
      item.category.toLowerCase().includes(trimmedLower)
  );

  const combinedResults = trimmedLower ? [...remoteResults, ...quickMatches] : quickMatches;

  const handleSelect = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '80px 16px 16px 16px',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Tìm kiếm học tập"
        style={{
          width: '100%',
          maxWidth: '580px',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1.5px solid #e2e8f0',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '80vh',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '12px 16px',
            borderBottom: '1px solid #f1f5f9',
            gap: '12px',
          }}
        >
          <Search size={18} style={{ color: '#4338ca', flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Tìm từ vựng, bài học HSK, lớp học hoặc tính năng..."
            value={query}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (!val.trim()) {
                setRemoteResults([]);
                setIsLoading(false);
                setErrorMsg(null);
              }
            }}
            autoFocus
            data-testid="student-search-input"
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              fontSize: '14px',
              fontWeight: 500,
              color: '#0f172a',
              backgroundColor: 'transparent',
            }}
          />
          {isLoading && <Loader2 size={16} className="animate-spin" style={{ color: '#4338ca', flexShrink: 0 }} />}
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            style={{
              background: 'none',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
          {errorMsg && (
            <div
              role="alert"
              style={{
                margin: '6px 4px 10px',
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#991b1b',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={14} />
                {errorMsg}
              </span>
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                style={{
                  border: '1px solid #fca5a5',
                  background: '#ffffff',
                  color: '#991b1b',
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Thử lại
              </button>
            </div>
          )}

          {isLoading && combinedResults.length === 0 ? (
            <div style={{ padding: '32px 16px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
              Đang tìm kiếm dữ liệu thực tế...
            </div>
          ) : combinedResults.length === 0 ? (
            <div
              style={{
                padding: '32px 16px',
                textAlign: 'center',
                color: '#64748b',
                fontSize: '13px',
              }}
            >
              Không tìm thấy kết quả nào khớp với &quot;{query}&quot;
            </div>
          ) : (
            combinedResults.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.path)}
                  style={{
                    width: '100%',
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    gap: '12px',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#f1f5f9';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        backgroundColor: '#eef2ff',
                        color: '#4338ca',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: '#0f172a',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.title}
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                        {item.subtitle || `${item.category} • ${item.path}`}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {item.badge && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          backgroundColor: '#e0e7ff',
                          color: '#4338ca',
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                    <ArrowRight size={14} style={{ color: '#94a3b8' }} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          style={{
            padding: '8px 16px',
            backgroundColor: '#f8fafc',
            borderTop: '1px solid #f1f5f9',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '11px',
            color: '#64748b',
          }}
        >
          <span>Nhấn <kbd style={{ padding: '1px 5px', borderRadius: '4px', background: '#e2e8f0', color: '#334155', fontWeight: 600 }}>Esc</kbd> để đóng</span>
          <span>Tìm kiếm bài học, từ vựng &amp; lớp học</span>
        </div>
      </div>
    </div>
  );
};
