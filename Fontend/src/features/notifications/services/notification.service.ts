import { httpClient } from '../../../core/api/client/http-client';

export interface UserNotificationDto {
  id: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'SYSTEM';
  linkUrl?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationFeedDto {
  items: UserNotificationDto[];
  unreadCount: number;
}

export const notificationService = {
  getMyNotifications(unreadOnly = false, limit = 30): Promise<NotificationFeedDto> {
    return httpClient.get<NotificationFeedDto>('/notifications', {
      params: { unreadOnly, limit },
    });
  },

  markAsRead(id: string): Promise<void> {
    return httpClient.post<void>(`/notifications/${encodeURIComponent(id)}/read`, {});
  },

  markAllAsRead(): Promise<{ markedCount: number }> {
    return httpClient.post<{ markedCount: number }>('/notifications/read-all', {});
  },
};
