import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bell, Check, CheckCheck, LoaderCircle, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { notificationService, type UserNotificationDto } from '../services/notification.service';
import { getSafeStudentNotificationPath } from '../utils/student-notification-link';
import './student-notifications-page.css';

type FeedFilter = 'all' | 'unread';
type TypeFilter = 'all' | UserNotificationDto['type'];

const notificationType: Record<UserNotificationDto['type'], string> = {
  INFO: 'Thông tin', SUCCESS: 'Cập nhật thành công', WARNING: 'Cần lưu ý', SYSTEM: 'Hệ thống',
};

const formatDate = (date: string) => {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? 'Thời gian không xác định' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(value);
};

export const StudentNotificationsPage = () => {
  const navigate = useNavigate();
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<UserNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadFeed = useCallback(async (filter: FeedFilter = feedFilter) => {
    setLoading(true);
    setError(null);
    try {
      const feed = await notificationService.getMyNotifications(filter === 'unread', 100);
      setItems(feed.items);
      setUnreadCount(feed.unreadCount);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Không thể tải thông báo.');
    } finally {
      setLoading(false);
    }
  }, [feedFilter]);

  useEffect(() => { void loadFeed(); }, [loadFeed]);

  const visibleItems = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi');
    return items.filter((item) => {
      const typeMatches = typeFilter === 'all' || item.type === typeFilter;
      const queryMatches = !normalized || `${item.title} ${item.message}`.toLocaleLowerCase('vi').includes(normalized);
      return typeMatches && queryMatches;
    });
  }, [items, query, typeFilter]);

  const markAsRead = async (item: UserNotificationDto) => {
    if (item.isRead || pendingId) return true;
    setPendingId(item.id);
    setActionError(null);
    try {
      await notificationService.markAsRead(item.id);
      setItems((current) => current
        .map((entry) => entry.id === item.id ? { ...entry, isRead: true } : entry)
        .filter((entry) => feedFilter !== 'unread' || entry.id !== item.id));
      setUnreadCount((count) => Math.max(0, count - 1));
      return true;
    } catch (actionFailure) {
      setActionError(actionFailure instanceof Error ? actionFailure.message : 'Không thể cập nhật trạng thái đã đọc.');
      return false;
    } finally {
      setPendingId(null);
    }
  };

  const openNotification = async (item: UserNotificationDto) => {
    const saved = await markAsRead(item);
    if (!saved) return;
    const safePath = getSafeStudentNotificationPath(item.linkUrl);
    if (safePath) navigate(safePath);
  };

  const markAllAsRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setActionError(null);
    try {
      await notificationService.markAllAsRead();
      setItems((current) => feedFilter === 'unread' ? [] : current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (actionFailure) {
      setActionError(actionFailure instanceof Error ? actionFailure.message : 'Không thể đánh dấu tất cả đã đọc.');
    } finally {
      setMarkingAll(false);
    }
  };

  const changeFeedFilter = (filter: FeedFilter) => {
    if (filter === feedFilter) return;
    setFeedFilter(filter);
    setLoading(true);
    setError(null);
  };

  return (
    <main className="student-content-container student-notifications-page">
      <header className="notifications-heading">
        <div><p className="notifications-eyebrow">CẬP NHẬT TÀI KHOẢN</p><h1>Thông báo</h1><p>Theo dõi cập nhật về lớp học, bài tập và hoạt động học tập.</p></div>
        <div className="notifications-unread-total"><span>Chưa đọc</span><strong>{unreadCount}</strong></div>
      </header>

      <section className="notifications-workspace" aria-label="Hộp thư thông báo">
        <div className="notifications-toolbar">
          <div className="notifications-tabs" role="tablist" aria-label="Lọc trạng thái thông báo">
            <button type="button" role="tab" aria-selected={feedFilter === 'all'} onClick={() => changeFeedFilter('all')}>Tất cả</button>
            <button type="button" role="tab" aria-selected={feedFilter === 'unread'} onClick={() => changeFeedFilter('unread')}>Chưa đọc <span>{unreadCount}</span></button>
          </div>
          <div className="notifications-actions">
            <label className="notifications-search"><Search size={16} /><span className="notifications-sr-only">Tìm thông báo</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm trong thông báo" /></label>
            <label className="notifications-type-filter"><span className="notifications-sr-only">Lọc loại thông báo</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as TypeFilter)}><option value="all">Mọi loại</option><option value="INFO">Thông tin</option><option value="SUCCESS">Thành công</option><option value="WARNING">Cần lưu ý</option><option value="SYSTEM">Hệ thống</option></select></label>
            <button className="notifications-mark-all" type="button" onClick={() => void markAllAsRead()} disabled={markingAll || unreadCount === 0}><CheckCheck size={15} />{markingAll ? 'Đang cập nhật' : 'Đọc tất cả'}</button>
          </div>
        </div>

        {actionError && <div className="notifications-action-error" role="alert">{actionError}</div>}
        {error ? <div className="notifications-state notifications-error-state" role="alert"><RefreshCw size={23} /><h2>Không thể tải thông báo</h2><p>{error}</p><button type="button" onClick={() => void loadFeed()}>Thử lại</button></div>
          : loading ? <div className="notifications-loading" role="status"><LoaderCircle size={21} className="notifications-spin" />Đang tải thông báo…</div>
            : visibleItems.length === 0 ? <div className="notifications-state"><Bell size={24} /><h2>{query || typeFilter !== 'all' ? 'Không tìm thấy thông báo phù hợp' : feedFilter === 'unread' ? 'Bạn đã đọc hết thông báo' : 'Chưa có thông báo'}</h2><p>{query || typeFilter !== 'all' ? 'Thử thay đổi từ khóa hoặc loại thông báo.' : feedFilter === 'unread' ? 'Khi có cập nhật mới, thông báo chưa đọc sẽ xuất hiện tại đây.' : 'Các cập nhật dành cho tài khoản của bạn sẽ được lưu tại đây.'}</p></div>
              : <div className="notification-list" aria-live="polite">
                {visibleItems.map((item) => {
                  const safePath = getSafeStudentNotificationPath(item.linkUrl);
                  return <article className={`notification-row${item.isRead ? '' : ' notification-row-unread'}`} key={item.id}>
                    <div className={`notification-type-icon notification-type-${item.type.toLowerCase()}`}>{item.type === 'SUCCESS' ? <Check size={17} /> : item.type === 'SYSTEM' ? <ShieldCheck size={17} /> : <Bell size={17} />}</div>
                    <div className="notification-row-content"><div className="notification-row-topline"><span className={`notification-type-label notification-label-${item.type.toLowerCase()}`}>{notificationType[item.type]}</span>{!item.isRead && <span className="notification-unread-mark">Chưa đọc</span>}</div><h2>{item.title}</h2><p>{item.message}</p><time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time></div>
                    <div className="notification-row-controls">{safePath && <button type="button" className="notification-open-link" onClick={() => void openNotification(item)}>Mở nội dung <ArrowUpRight size={15} /></button>}{!item.isRead && <button type="button" className="notification-read-button" onClick={() => void markAsRead(item)} disabled={pendingId === item.id} aria-label={`Đánh dấu đã đọc: ${item.title}`}>{pendingId === item.id ? <LoaderCircle size={16} className="notifications-spin" /> : <Check size={16} />}<span>Đã đọc</span></button>}</div>
                  </article>;
                })}
                <p className="notifications-retention-note">Hiển thị tối đa 100 thông báo gần nhất. Lịch sử cũ hơn chưa có phân trang trong dịch vụ hiện tại.</p>
              </div>}
      </section>
    </main>
  );
};

export default StudentNotificationsPage;
