import React, { useState, useEffect } from 'react';
import { Bell, CheckCheck, Settings } from 'lucide-react';
import { PageHeader } from '../../shared/components';
import { httpClient } from '../../../core/api/client/http-client';
import { useAuthContext } from '../../../features/auth/context/AuthContext';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  linkUrl?: string | null;
  createdAt: string;
}

export const SupportPersonalPage: React.FC<{ section: 'notifications' | 'settings' }> = ({ section }) => {
  const { user } = useAuthContext();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    try {
      const res = await httpClient.get<{ items: NotificationItem[]; unreadCount: number }>('/notifications/me');
      setItems(res?.items || []);
      setUnreadCount(res?.unreadCount || 0);
    } catch {
      setItems([]);
    }
  };

  useEffect(() => {
    if (section !== 'notifications') return;
    const t = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => window.clearTimeout(t);
  }, [section]);

  if (section === 'settings') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <PageHeader title="Cài đặt cá nhân" subtitle="Thông tin tài khoản nhân viên Hỗ trợ" />
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '18px', maxWidth: '560px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700 }}>
            <Settings size={16} color="#0284c7" /> Hồ sơ nhân viên Support
          </div>
          <div>Họ tên: <strong>{user?.fullName || user?.email || 'Support Staff'}</strong></div>
          <div>Email: <strong>{user?.email || '—'}</strong></div>
          <div>Vai trò: <strong>{user?.role || 'SUPPORT'}</strong></div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <PageHeader title="Thông báo hỗ trợ" subtitle={`Bạn có ${unreadCount} thông báo chưa đọc`} />

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          onClick={() => void httpClient.post('/notifications/read-all', {}).then(() => loadNotifications())}
          style={{
            padding: '7px 14px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            fontSize: '12px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            cursor: 'pointer',
          }}
        >
          <CheckCheck size={14} /> Đánh dấu tất cả đã đọc
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {items.length === 0 ? (
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
            Chưa có thông báo nào.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              onClick={() => void httpClient.patch(`/notifications/${encodeURIComponent(n.id)}/read`, {}).then(() => loadNotifications())}
              style={{
                backgroundColor: n.isRead ? '#ffffff' : '#f0f9ff',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '12px 14px',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, color: '#0284c7' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><Bell size={13} /> {n.title}</span>
                <span style={{ color: '#64748b', fontWeight: 400 }}>{new Date(n.createdAt).toLocaleString('vi-VN')}</span>
              </div>
              <div style={{ fontSize: '13px', marginTop: '4px' }}>{n.message}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
