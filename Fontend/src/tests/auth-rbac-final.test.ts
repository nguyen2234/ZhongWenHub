// @ts-ignore
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { managementAuthService } from '../management/shared/services/management-auth.service';
import { adminUserService } from '../management/admin/users/services/user.service';
import { authTokenService } from '../core/api/client/auth-token.service';
import type { UserRole } from '../types/roles';

describe('Final Auth & Native RBAC 4-Role Enforcement', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    authTokenService.clearTokens();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    authTokenService.clearTokens();
  });

  it('enforces native RBAC across all 4 roles (ADMIN, CONTENT_MANAGER, TEACHER, STUDENT)', () => {
    const roles: UserRole[] = ['ADMIN', 'CONTENT_MANAGER', 'TEACHER', 'STUDENT'];
    expect(roles).toHaveLength(4);

    managementAuthService.switchRole('ADMIN');
    expect(managementAuthService.canAccessWorkspace('ADMIN')).toBe(true);
    expect(managementAuthService.canAccessWorkspace('CONTENT_MANAGER')).toBe(true);
    expect(managementAuthService.canAccessWorkspace('TEACHER')).toBe(true);
    expect(managementAuthService.canManageContent()).toBe(true);

    managementAuthService.switchRole('CONTENT_MANAGER');
    expect(managementAuthService.canAccessWorkspace('CONTENT_MANAGER')).toBe(true);
    expect(managementAuthService.canAccessWorkspace('ADMIN')).toBe(false);
    expect(managementAuthService.canAccessWorkspace('TEACHER')).toBe(false);
    expect(managementAuthService.canManageContent()).toBe(true);

    managementAuthService.switchRole('TEACHER');
    expect(managementAuthService.canAccessWorkspace('TEACHER')).toBe(true);
    expect(managementAuthService.canAccessWorkspace('CONTENT_MANAGER')).toBe(false);
    expect(managementAuthService.canAccessWorkspace('ADMIN')).toBe(false);
    expect(managementAuthService.canManageContent()).toBe(false);

    managementAuthService.switchRole('STUDENT');
    expect(managementAuthService.canAccessWorkspace('STUDENT')).toBe(true);
    expect(managementAuthService.canAccessWorkspace('TEACHER')).toBe(false);
    expect(managementAuthService.canAccessWorkspace('CONTENT_MANAGER')).toBe(false);
    expect(managementAuthService.canAccessWorkspace('ADMIN')).toBe(false);
    expect(managementAuthService.canManageContent()).toBe(false);
  });

  it('fetches paged auth audit records from /api/v1/admin/users/audit', async () => {
    authTokenService.setSession({ accessToken: 'test-admin-jwt' });
    let capturedUrl = '';

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 'audit-1',
              userId: 'user-1',
              username: 'admin',
              action: 'LOGIN_SUCCESS',
              ipAddress: '127.0.0.1',
              success: true,
              details: 'Đăng nhập thành công.',
              createdAt: '2026-12-02T09:00:00Z',
            },
          ],
          totalItems: 1,
          totalPages: 1,
          page: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await adminUserService.fetchAuthAudit({
      userId: 'user-1',
      action: 'LOGIN_SUCCESS',
      success: true,
      page: 1,
      pageSize: 10,
    });

    expect(capturedUrl).toContain('admin/users/audit?');
    expect(capturedUrl).toContain('userId=user-1');
    expect(capturedUrl).toContain('action=LOGIN_SUCCESS');
    expect(capturedUrl).toContain('success=true');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].action).toBe('LOGIN_SUCCESS');
    expect(result.totalItems).toBe(1);
  });
});
