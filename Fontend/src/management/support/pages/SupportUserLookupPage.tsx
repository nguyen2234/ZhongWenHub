import React, { useState, useEffect, useCallback } from 'react';
import { Search, User, Shield, BookOpen, LifeBuoy } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { supportTicketService } from '../services/support-ticket.service';
import type { SupportUserLookupItem, SupportUserLookupDetail } from '../types/support-ticket.types';

export const SupportUserLookupPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<SupportUserLookupItem[]>([]);
  const [detail, setDetail] = useState<SupportUserLookupDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async (q: string) => {
    try {
      const list = await supportTicketService.searchUsersAsync(q);
      setUsers(Array.isArray(list) ? list : []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Không thể tra cứu người dùng.');
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadUsers('');
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadUsers]);

  const handleSelectUser = async (id: string) => {
    try {
      const d = await supportTicketService.getUserDetailAsync(id);
      setDetail(d);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải hồ sơ tra cứu tối thiểu.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <PageHeader
        title="Tra cứu người dùng (Chỉ đọc)"
        subtitle="Xem thông tin tối thiểu phục vụ hỗ trợ; mọi truy vấn chi tiết được ghi nhận vào nhật ký kiểm toán"
      />

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: detail ? '1.1fr 1fr' : '1fr', gap: '16px' }}>
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadUsers(search);
            }}
            style={{ display: 'flex', gap: '8px' }}
          >
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên hoặc email..."
                style={{ width: '100%', padding: '8px 12px 8px 32px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
              />
            </div>
            <button
              type="submit"
              style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
            >
              Tra cứu
            </button>
          </form>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#64748b' }}>
                  <th style={{ padding: '8px' }}>Họ tên & Email</th>
                  <th style={{ padding: '8px' }}>Vai trò</th>
                  <th style={{ padding: '8px' }}>Trạng thái</th>
                  <th style={{ padding: '8px' }}>Gói</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => void handleSelectUser(u.id)}
                    style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '8px' }}>
                      <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{u.email}</div>
                    </td>
                    <td style={{ padding: '8px' }}>{u.roles.join(', ') || 'STUDENT'}</td>
                    <td style={{ padding: '8px' }}>{u.accountStatus}</td>
                    <td style={{ padding: '8px' }}>{u.subscriptionPlan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {detail && (
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '13px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '15px' }}>
              <User size={17} color="#0284c7" /> {detail.fullName}
            </div>
            <div>Email: {detail.email}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Shield size={14} /> Vai trò: <strong>{detail.roles.join(', ')}</strong> · Trạng thái: <strong>{detail.accountStatus}</strong>
            </div>
            <div>Gói dịch vụ: <strong>{detail.subscriptionPlan}</strong></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <BookOpen size={14} /> Tiến độ giới hạn: HSK {detail.selectedHskLevel || 1} · {detail.completedLessonsCount} bài hoàn thành · {detail.xpTotal} XP · Chuỗi {detail.streakDays} ngày
            </div>

            <div>
              <strong>Lớp học liên quan ({detail.classes.length})</strong>
              {detail.classes.length === 0 ? (
                <div style={{ color: '#64748b' }}>Chưa tham gia lớp học.</div>
              ) : (
                detail.classes.map((c) => (
                  <div key={c.classId}>• [{c.classCode}] {c.className} ({c.status})</div>
                ))
              )}
            </div>

            <div>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <LifeBuoy size={14} /> Lịch sử hỗ trợ ({detail.supportHistory.length})
              </strong>
              {detail.supportHistory.length === 0 ? (
                <div style={{ color: '#64748b' }}>Chưa có yêu cầu hỗ trợ.</div>
              ) : (
                detail.supportHistory.map((t) => (
                  <div key={t.id}>• [{t.ticketCode}] {t.subject} ({t.status})</div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
