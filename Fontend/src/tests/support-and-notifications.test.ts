// @ts-ignore
import { describe, it, expect, afterEach } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { studentSupportService } from '../features/support/services/support.service';
import { notificationService } from '../features/notifications/services/notification.service';
import { supportTicketService } from '../management/support/services/support-ticket.service';
import { authTokenService } from '../core/api/client/auth-token.service';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('P07 Support Reporting & P08 Notifications Contracts', () => {
  it('studentSupportService sends POST /support/tickets and GET /support/tickets/me', async () => {
    const calls: string[] = [];
    globalThis.fetch = async (url: string) => {
      calls.push(String(url));
      if (String(url).endsWith('/support/tickets')) {
        return new Response(JSON.stringify({ id: 't1', ticketCode: 'TICK-1001', status: 'NEW' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const created = await studentSupportService.createTicket({
      subject: 'Lỗi audio',
      description: 'Không phát được',
      category: 'CONTENT',
      priority: 'HIGH',
    });
    const mine = await studentSupportService.getMyTickets();

    expect(created.ticketCode).toBe('TICK-1001');
    expect(Array.isArray(mine)).toBe(true);
    expect(calls[0]).toContain('/support/tickets');
    expect(calls[1]).toContain('/support/tickets/me');
  });

  it('notificationService calls GET /notifications, read, and read-all', async () => {
    const calls: string[] = [];
    globalThis.fetch = async (url: string) => {
      calls.push(String(url));
      if (String(url).includes('/read-all')) {
        return new Response(JSON.stringify({ markedCount: 2 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (String(url).includes('/read')) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify({ items: [], unreadCount: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const feed = await notificationService.getMyNotifications();
    await notificationService.markAsRead('notif-1');
    const all = await notificationService.markAllAsRead();

    expect(feed.unreadCount).toBe(0);
    expect(all.markedCount).toBe(2);
    expect(calls.some((u) => u.includes('/notifications'))).toBe(true);
    expect(calls.some((u) => u.includes('/notifications/notif-1/read'))).toBe(true);
    expect(calls.some((u) => u.includes('/notifications/read-all'))).toBe(true);
  });

  it('registers /support route in student.routes.tsx', () => {
    const routesSrc = fs.readFileSync(
      path.resolve(__dirname, '../app/router/student.routes.tsx'),
      'utf8'
    );
    expect(routesSrc).toContain("path: 'support'");
  });

  it('supportTicketService.downloadAttachmentAsync sends in-memory Authorization Bearer header', async () => {
    authTokenService.setSession({ accessToken: 'in-mem-jwt-token' });
    let capturedAuth: string | null = null;
    let capturedUrl = '';
    globalThis.fetch = async (url: string, init?: RequestInit) => {
      capturedUrl = String(url);
      const hdrs = init?.headers as Record<string, string> | undefined;
      capturedAuth = hdrs?.Authorization ?? null;
      return new Response(new Blob(['hello']), { status: 200 });
    };

    await supportTicketService.downloadAttachmentAsync('t-1', 'att-1', 'log.txt');
    expect(capturedUrl).toBe('/api/v1/support/tickets/t-1/attachments/att-1');
    expect(capturedAuth).toBe('Bearer in-mem-jwt-token');
    authTokenService.clearTokens();
  });
});
