import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { notificationService, type UserNotificationDto } from '../services/notification.service';
import { useAuthContext } from '../../auth/context/AuthContext';
import { getSafeStudentNotificationPath } from '../utils/student-notification-link';
import { getSafeManagementNotificationPath } from '../utils/management-notification-link';

export const NotificationBell: React.FC<{ studentBrand?: boolean }> = ({ studentBrand = false }) => {
  const navigate = useNavigate();
  const { user, isLoading: authLoading, isAuthenticated } = useAuthContext();
  const userId = isAuthenticated ? user?.id ?? null : null;
  const currentUserId = useRef(userId);
  currentUserId.current = userId;
  const requestVersion = useRef(0);
  const [open, setOpen] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [feedItems, setItems] = useState<UserNotificationDto[]>([]);
  const [feedUnreadCount, setUnreadCount] = useState(0);
  const items = userId && loadedFor === userId ? feedItems : [];
  const unreadCount = userId && loadedFor === userId ? feedUnreadCount : 0;
  const [actionError, setActionError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!userId) return;
    const version = ++requestVersion.current;
    try {
      const feed = await notificationService.getMyNotifications(false, 15);
      if (currentUserId.current !== userId || version !== requestVersion.current) return;
      setItems(feed.items || []);
      setUnreadCount(feed.unreadCount || 0);
      setLoadedFor(userId);
    } catch {
      if (currentUserId.current !== userId || version !== requestVersion.current) return;
      setLoadedFor(userId);
      setActionError('Không thể tải thông báo. Vui lòng thử lại.');
    }
  }, [userId]);

  useEffect(() => {
    ++requestVersion.current;
    setLoadedFor(null);
    setItems([]);
    setUnreadCount(0);
    setOpen(false);
    setActionError(null);
    if (!authLoading && userId) void loadNotifications();
    return () => { ++requestVersion.current; };
  }, [authLoading, userId, loadNotifications]);

  const handleMarkRead = async (n: UserNotificationDto) => {
    if (!n.isRead) {
      try {
        await notificationService.markAsRead(n.id);
        if (currentUserId.current !== userId) return;
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        if (currentUserId.current === userId) setActionError('Không thể cập nhật trạng thái đã đọc. Vui lòng thử lại.');
        return;
      }
    }
    if (n.linkUrl) {
      const target = studentBrand ? getSafeStudentNotificationPath(n.linkUrl) : getSafeManagementNotificationPath(n.linkUrl);
      if (target) { setOpen(false); navigate(target); }
      else setActionError('Liên kết trong thông báo không khả dụng.');
    } else setOpen(false);
  };

  const handleMarkAll = async () => {
    try {
      await notificationService.markAllAsRead();
      if (currentUserId.current !== userId) return;
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      setUnreadCount(0);
    } catch {
      if (currentUserId.current === userId) setActionError('Không thể đánh dấu tất cả đã đọc. Vui lòng thử lại.');
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          setActionError(null);
          if (next) void loadNotifications();
        }}
        aria-label="Thông báo"
        style={{
          position: 'relative',
          width: '32px',
          height: '32px',
          borderRadius: '999px',
          border: '1px solid #e2e8f0',
          backgroundColor: open ? 'var(--primary-light)' : '#ffffff',
          color: open ? 'var(--primary)' : '#475569',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
        }}
      >
        <Bell size={15} />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              minWidth: '16px',
              height: '16px',
              padding: '0 4px',
              borderRadius: '999px',
              backgroundColor: studentBrand ? 'var(--primary)' : '#ef4444',
              color: '#ffffff',
              fontSize: '10px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && userId && loadedFor === userId && (
        <div
          style={{
            position: 'absolute',
            top: '40px',
            right: 0,
            width: '320px',
            maxHeight: '380px',
            overflowY: 'auto',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14)',
            zIndex: 1300,
            padding: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <strong style={{ fontSize: '13px', color: '#0f172a' }}>Thông báo ({unreadCount})</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAll()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', border: 'none', background: 'none', color: 'var(--primary)', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
              >
                <CheckCheck size={13} /> Đọc tất cả
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div style={{ padding: '20px 8px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
              Chưa có thông báo mới.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {items.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => void handleMarkRead(n)}
                  style={{
                    textAlign: 'left',
                    padding: '10px',
                    borderRadius: '10px',
                    border: '1px solid #f1f5f9',
                    backgroundColor: n.isRead ? '#ffffff' : '#f8fafc',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '12px', fontWeight: n.isRead ? 600 : 700, color: '#0f172a' }}>
                    {n.title}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                    {n.message}
                  </div>
                </button>
              ))}
            </div>
          )}
          {actionError && <div role="alert" style={{ padding: '8px 4px', color: 'var(--danger)', fontSize: '11px' }}>{actionError}</div>}
          {studentBrand && (
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '36px', marginTop: '9px', borderTop: '1px solid var(--border)', color: 'var(--primary)', fontSize: '11px', fontWeight: 650, textDecoration: 'none' }}
            >
              Mở hộp thư thông báo
            </Link>
          )}
        </div>
      )}
    </div>
  );
};
