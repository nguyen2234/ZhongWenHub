import React, { useState, useEffect, useCallback } from 'react';
import { FileText, Plus, Search } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { supportTicketService } from '../services/support-ticket.service';
import type { SupportResponseTemplate } from '../types/support-ticket.types';

export const SupportTemplatesPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [templates, setTemplates] = useState<SupportResponseTemplate[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SupportResponseTemplate | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [shortcut, setShortcut] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    try {
      const list = await supportTicketService.getResponseTemplatesAsync(undefined, search, true);
      setTemplates(Array.isArray(list) ? list : []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải mẫu phản hồi.');
    }
  }, [search]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadTemplates();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadTemplates]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await supportTicketService.upsertResponseTemplateAsync(editing?.id || null, {
        title,
        category,
        shortcut: shortcut || undefined,
        content,
        isActive: true,
      });
      setShowForm(false);
      setEditing(null);
      setTitle('');
      setShortcut('');
      setContent('');
      void loadTemplates();
    } catch (err: any) {
      setError(err?.message || 'Không thể lưu mẫu phản hồi.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <PageHeader title="Mẫu phản hồi hỗ trợ" subtitle="Tạo và quản lý câu trả lời mẫu để chèn nhanh vào khung soạn thảo (không tự động gửi)" />

      {error && <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mẫu phản hồi..."
            style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setTitle('');
            setShortcut('');
            setContent('');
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
          <Plus size={15} /> Tạo mẫu phản hồi
        </button>
      </div>

      {showForm && (
        <form onSubmit={(e) => void handleSave(e)} style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <strong style={{ fontSize: '14px' }}>{editing ? 'Sửa mẫu phản hồi' : 'Thêm mẫu phản hồi mới'}</strong>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên mẫu" style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            <input value={shortcut} onChange={(e) => setShortcut(e.target.value)} placeholder="Mã tắt (vd: /vip)" style={{ width: '160px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
            <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
              <option value="ACCOUNT">Tài khoản</option>
              <option value="HSK_CURRICULUM">Giáo trình HSK</option>
              <option value="HOMEWORK">Bài tập</option>
              <option value="CLASSES">Lớp học</option>
              <option value="AI">AI</option>
              <option value="BILLING">Gói dịch vụ</option>
              <option value="TECHNICAL">Lỗi kỹ thuật</option>
            </select>
          </div>
          <textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Nội dung mẫu..." style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={() => setShowForm(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}>Hủy</button>
            <button type="submit" style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontWeight: 600 }}>Lưu mẫu</button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
        {templates.map((t) => (
          <div key={t.id} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#0284c7' }}>
              <span><FileText size={12} style={{ verticalAlign: 'middle' }} /> {t.category}</span>
              {t.shortcut && <span>{t.shortcut}</span>}
            </div>
            <div style={{ fontWeight: 700, fontSize: '14px' }}>{t.title}</div>
            <div style={{ fontSize: '12px', color: '#475569', whiteSpace: 'pre-wrap' }}>{t.content}</div>
            <div style={{ marginTop: 'auto', paddingTop: '6px' }}>
              <button
                type="button"
                onClick={() => {
                  setEditing(t);
                  setTitle(t.title);
                  setCategory(t.category);
                  setShortcut(t.shortcut || '');
                  setContent(t.content);
                  setShowForm(true);
                }}
                style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '12px', cursor: 'pointer' }}
              >
                Chỉnh sửa
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
