import React, { useState, useEffect, useCallback } from 'react';
import { BookOpen, Plus, Search, CheckCircle, EyeOff } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { supportTicketService } from '../services/support-ticket.service';
import type { SupportKnowledgeArticle } from '../types/support-ticket.types';

const KB_CATEGORIES = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ACCOUNT', label: 'Tài khoản' },
  { id: 'HSK_CURRICULUM', label: 'Giáo trình HSK' },
  { id: 'HOMEWORK', label: 'Bài tập' },
  { id: 'CLASSES', label: 'Lớp học' },
  { id: 'AI', label: 'AI' },
  { id: 'BILLING', label: 'Gói dịch vụ' },
  { id: 'TECHNICAL', label: 'Lỗi kỹ thuật' },
];

export const SupportKnowledgeBasePage: React.FC = () => {
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [articles, setArticles] = useState<SupportKnowledgeArticle[]>([]);
  const [editing, setEditing] = useState<SupportKnowledgeArticle | null>(null);
  const [title, setTitle] = useState('');
  const [formCategory, setFormCategory] = useState('TECHNICAL');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadArticles = useCallback(async () => {
    try {
      const list = await supportTicketService.getKnowledgeArticlesAsync(category, search, true);
      setArticles(Array.isArray(list) ? list : []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải kho kiến thức.');
    }
  }, [category, search]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadArticles();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadArticles]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await supportTicketService.upsertKnowledgeArticleAsync(editing?.id || null, {
        title,
        category: formCategory,
        summary,
        content,
        isPublished,
      });
      setShowForm(false);
      setEditing(null);
      setTitle('');
      setSummary('');
      setContent('');
      void loadArticles();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu bài viết.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <PageHeader title="Kho kiến thức hỗ trợ" subtitle="Quản lý bài viết hướng dẫn xử lý sự cố theo 7 nhóm nghiệp vụ" />

      {error && <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {KB_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: 600,
                border: '1px solid',
                borderColor: category === c.id ? '#0284c7' : '#e2e8f0',
                backgroundColor: category === c.id ? '#f0f9ff' : '#ffffff',
                color: category === c.id ? '#0369a1' : '#475569',
                cursor: 'pointer',
              }}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm bài viết..."
              style={{ padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setTitle('');
              setSummary('');
              setContent('');
              setFormCategory('TECHNICAL');
              setIsPublished(true);
              setShowForm(true);
            }}
            style={{
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
            }}
          >
            <Plus size={15} /> Thêm bài viết
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={(e) => void handleSave(e)} style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <strong style={{ fontSize: '14px' }}>{editing ? 'Chỉnh sửa bài viết' : 'Tạo bài viết mới'}</strong>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tiêu đề bài viết" style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <select value={formCategory} onChange={(e) => setFormCategory(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              {KB_CATEGORIES.filter((c) => c.id !== 'ALL').map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
              <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} /> Công bố ngay
            </label>
          </div>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Tóm tắt ngắn" style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
          <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Nội dung hướng dẫn chi tiết..." style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => setShowForm(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}>Hủy</button>
            <button type="submit" style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontWeight: 600 }}>Lưu bài viết</button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '12px' }}>
        {articles.map((a) => (
          <div key={a.id} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, color: '#0284c7' }}>
              <span><BookOpen size={12} style={{ verticalAlign: 'middle' }} /> {a.category}</span>
              <span>{a.isPublished ? 'Đã công bố' : 'Bản nháp'}</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '14px' }}>{a.title}</div>
            <div style={{ fontSize: '12px', color: '#475569' }}>{a.summary || a.content.slice(0, 140)}</div>
            <div style={{ display: 'flex', gap: '8px', marginTop: 'auto', paddingTop: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setEditing(a);
                  setTitle(a.title);
                  setFormCategory(a.category);
                  setSummary(a.summary);
                  setContent(a.content);
                  setIsPublished(a.isPublished);
                  setShowForm(true);
                }}
                style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '12px', cursor: 'pointer' }}
              >
                Sửa
              </button>
              <button
                type="button"
                onClick={() => void supportTicketService.setArticlePublishedAsync(a.id, !a.isPublished).then(() => loadArticles())}
                style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
              >
                {a.isPublished ? <><EyeOff size={12} /> Ẩn</> : <><CheckCircle size={12} /> Công bố</>}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
