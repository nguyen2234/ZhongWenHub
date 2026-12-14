import type {
  LoginRequest,
  RegisterRequest,
  ResetPasswordRequest,
  ChangePasswordRequest,
  AuthResponse,
  AuthUser,
} from '../types/auth.types';
import type { UserRole } from '../../../types/roles';
import { resolveAuthMockEnabled } from '../../../core/api/client/api-config';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { httpClient } from '../../../core/api/client/http-client';
import { managementAuthService } from '../../../management/shared/services/management-auth.service';
import { setDevStudentIdentity, clearStudentIdentity, DEFAULT_DEMO_STUDENT_ID } from './student-identity.adapter';
import { studentAttemptService } from '../../homework/services/student-attempt.service';

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  const cleanBase = base.replace(/\/+$/, '');
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  return `${cleanBase}/${cleanEndpoint}`;
}

const isAuthMockTestRuntime = resolveAuthMockEnabled(
  typeof (globalThis as unknown as { Bun?: unknown }).Bun !== 'undefined',
  import.meta.env?.MODE
);

function resolvePrimaryRole(roles?: string[]): UserRole {
  // JWT handlers may emit the same role under both the short and URI claim
  // names. Treat repeated copies as one role while still rejecting genuinely
  // multi-role accounts.
  const normalized = [...new Set((roles ?? []).map((role) => role.trim().toUpperCase()))];
  const supportedRoles = new Set<UserRole>(['ADMIN', 'CONTENT_MANAGER', 'TEACHER', 'STUDENT']);
  if (normalized.length !== 1 || !supportedRoles.has(normalized[0] as UserRole)) {
    throw new Error('Vai trò tài khoản không hợp lệ. Vui lòng liên hệ quản trị viên.');
  }
  return normalized[0] as UserRole;
}

interface BackendUserPayload {
  id: string;
  username?: string;
  email: string;
  displayName?: string;
  avatarUrl?: string;
  roles?: string[];
  currentHskLevel?: string | number;
  streakDays?: number;
  xpPoints?: number;
  createdAt?: string;
}

function mapBackendUserToAuthUser(user: BackendUserPayload): AuthUser {
  if (!user?.id || !user.email) {
    throw new Error('Máy chủ trả về thông tin tài khoản không hợp lệ.');
  }
  const roles = [...new Set((user.roles ?? []).map((role) => role.trim().toUpperCase()))];
  const primaryRole = resolvePrimaryRole(roles);

  let hskLevel = 1;
  if (typeof user?.currentHskLevel === 'number') {
    hskLevel = user.currentHskLevel;
  } else if (typeof user?.currentHskLevel === 'string') {
    const match = user.currentHskLevel.match(/\d+/);
    if (match) hskLevel = parseInt(match[0], 10);
  }

  return {
    id: user.id,
    fullName: user.displayName || user.username || 'Người dùng',
    email: user.email,
    avatarUrl: user.avatarUrl,
    currentHskLevel: hskLevel,
    streakDays: typeof user.streakDays === 'number' ? user.streakDays : 0,
    xpPoints: typeof user.xpPoints === 'number' ? user.xpPoints : 0,
    roles,
    role: primaryRole,
    createdAt: user.createdAt,
  };
}

function syncManagementSession(authUser: AuthUser): void {
  managementAuthService.setSession({
    id: authUser.id,
    name: authUser.fullName,
    email: authUser.email,
    role: authUser.role as UserRole,
    permissions: [],
    avatarUrl: authUser.avatarUrl,
  });
}

let inFlightRefreshPromise: Promise<AuthResponse | null> | null = null;

export const authService = {
  /**
   * Real ASP.NET Core login
   */
  async login(request: LoginRequest): Promise<AuthResponse> {
    const emailTrimmed = request.email.trim();
    if (!emailTrimmed) {
      throw new Error('Email hoặc tên đăng nhập không được để trống.');
    }
    if (!request.password) {
      throw new Error('Mật khẩu không được để trống.');
    }

    if (isAuthMockTestRuntime) {
      const emailLower = emailTrimmed.toLowerCase();
      let role: UserRole = 'STUDENT';
      let id = `usr-${emailLower.split('@')[0]}`;
      let name = 'Học viên Demo';

      if (emailLower.includes('admin')) {
        role = 'ADMIN';
        id = 'usr-admin-01';
        name = 'Quản Trị Viên (Admin)';
      } else if (emailLower.includes('teacher')) {
        role = 'TEACHER';
        id = 'usr-teacher-01';
        name = 'Trần Thị Mai (Teacher)';
      } else if (emailLower.includes('content')) {
        role = 'CONTENT_MANAGER';
        id = 'usr-cm-01';
        name = 'Nguyễn Văn Minh (CM)';
      } else if (emailLower.includes('student') || emailLower.includes('demo') || emailLower === 'usr-st-01') {
        role = 'STUDENT';
        id = DEFAULT_DEMO_STUDENT_ID;
        name = 'Trần Thị Thu Thảo';
      }

      const mockUser: AuthUser = {
        id,
        fullName: name,
        email: emailTrimmed,
        avatarUrl: undefined,
        currentHskLevel: 2,
        streakDays: 3,
        xpPoints: 120,
        roles: [role],
        role,
      };

      const mockToken = `mock-jwt-token-${id}`;
      authTokenService.setSession({
        accessToken: mockToken,
        expiresAt: Date.now() + 86400000,
      });

      managementAuthService.setSession({
        id: mockUser.id,
        name: mockUser.fullName,
        email: mockUser.email,
        role: mockUser.role as UserRole,
        permissions: [],
        avatarUrl: mockUser.avatarUrl,
      });

      setDevStudentIdentity(mockUser.id);

      return {
        success: true,
        message: 'Đăng nhập thành công (Demo Mode)! Đang chuyển hướng...',
        user: mockUser,
        accessToken: mockToken,
      };
    }

    try {
      const response = await fetch(getApiUrl('auth/login'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, application/problem+json',
        },
        credentials: 'include',
        body: JSON.stringify({
          usernameOrEmail: emailTrimmed,
          password: request.password,
          rememberMe: Boolean(request.rememberMe),
        }),
      });

      if (!response.ok) {
        let errorDetail = 'Đăng nhập không thành công. Vui lòng kiểm tra lại thông tin.';
        try {
          const problem = await response.json();
          if (problem.detail) {
            errorDetail = problem.detail;
          } else if (problem.title) {
            errorDetail = problem.title;
          }
        } catch {
          // ignore json parse error
        }

        if (response.status === 401) {
          throw new Error('Email hoặc mật khẩu không chính xác. Vui lòng thử lại.');
        }

        if (response.status === 403) {
          throw new Error(errorDetail || 'Tài khoản của bạn đã bị khóa hoặc không khả dụng.');
        }

        throw new Error(errorDetail);
      }

      const data = await response.json();

      const authUser = mapBackendUserToAuthUser(data.user);
      if (typeof data.accessToken !== 'string' || !data.accessToken) {
        throw new Error('Máy chủ không trả về phiên đăng nhập hợp lệ.');
      }
      authTokenService.setSession({
        accessToken: data.accessToken,
        expiresAt: Date.now() + ((data.expiresIn || 900) * 1000),
      });

      // Sync management session
      syncManagementSession(authUser);

      // Sync student identity
      setDevStudentIdentity(data.user.id);

      return {
        success: true,
        message: 'Đăng nhập thành công! Đang chuyển hướng...',
        user: authUser,
        accessToken: data.accessToken,
      };
    } catch (err: unknown) {
      if (err instanceof Error) {
        throw err;
      }
      throw new Error('Không thể kết nối đến máy chủ Backend (http://127.0.0.1:5000). Vui lòng đảm bảo Backend ASP.NET Core đang chạy.');
    }
  },

  /**
   * Real ASP.NET Core session refresh
   */
  async refreshSession(): Promise<AuthResponse | null> {
    if (inFlightRefreshPromise) {
      return inFlightRefreshPromise;
    }

    inFlightRefreshPromise = (async () => {
      try {
        const response = await fetch(getApiUrl('auth/refresh'), {
          method: 'POST',
          headers: {
            Accept: 'application/json, application/problem+json',
          },
          credentials: 'include',
        });

        if (!response.ok) {
          authTokenService.clearTokens();
          return null;
        }

        const data = await response.json();
        const authUser = mapBackendUserToAuthUser(data.user);
        if (typeof data.accessToken !== 'string' || !data.accessToken) {
          throw new Error('Máy chủ không trả về phiên đăng nhập hợp lệ.');
        }
        authTokenService.setSession({
          accessToken: data.accessToken,
          expiresAt: Date.now() + ((data.expiresIn || 900) * 1000),
        });
        syncManagementSession(authUser);

        setDevStudentIdentity(data.user.id);

        return {
          success: true,
          user: authUser,
          accessToken: data.accessToken,
        };
      } catch {
        authTokenService.clearTokens();
        return null;
      } finally {
        inFlightRefreshPromise = null;
      }
    })();

    return inFlightRefreshPromise;
  },

  /**
   * Real ASP.NET Core get current profile (/me)
   */
  async getCurrentUser(): Promise<AuthUser | null> {
    let token = authTokenService.getAccessToken();
    if (!token) {
      const refreshResult = await this.refreshSession();
      if (!refreshResult || !refreshResult.user) {
        return null;
      }
      return refreshResult.user;
    }

    try {
      const response = await fetch(getApiUrl('auth/me'), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        credentials: 'include',
      });

      if (response.status === 401) {
        const refreshResult = await this.refreshSession();
        return refreshResult?.user ?? null;
      }

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      return mapBackendUserToAuthUser(data);
    } catch {
      return null;
    }
  },

  /**
   * Real ASP.NET Core logout
   */
  async logout(): Promise<void> {
    try {
      if (!isAuthMockTestRuntime) {
        await fetch(getApiUrl('auth/logout'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
        });
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      authTokenService.clearTokens();
      managementAuthService.clearSession();
      clearStudentIdentity();
      studentAttemptService.clearUserCache();
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('zwh_management_session');
          window.localStorage.removeItem('zh_active_student_id');
        } catch {
          // ignore
        }
      }
    }
  },

  /**
   * Real ASP.NET Core Update Current Profile
   */
  async updateProfile(payload: { displayName: string; avatarUrl?: string }): Promise<AuthUser> {
    let token = authTokenService.getAccessToken();
    if (!token) {
      const refreshed = await this.refreshSession();
      token = refreshed?.accessToken || null;
    }

    if (!token) {
      throw new Error('Chưa xác thực. Vui lòng đăng nhập lại.');
    }

    const response = await fetch(getApiUrl('auth/me'), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        Accept: 'application/json, application/problem+json',
      },
      credentials: 'include',
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      let errorDetail = 'Cập nhật thông tin không thành công.';
      try {
        const problem = await response.json();
        if (problem.detail) errorDetail = problem.detail;
        else if (problem.title) errorDetail = problem.title;
        if (problem.errors && typeof problem.errors === 'object') {
          const firstErr = Object.values(problem.errors).flat()[0];
          if (firstErr) errorDetail = String(firstErr);
        }
      } catch {
        // ignore json parse error
      }
      throw new Error(errorDetail);
    }

    const data = await response.json();
    const updatedUser = mapBackendUserToAuthUser(data);

    // Sync management session
    const session = managementAuthService.getSession();
    if (session) {
      managementAuthService.setSession({
        ...session,
        id: session.id || updatedUser.id,
        name: updatedUser.fullName,
        avatarUrl: updatedUser.avatarUrl,
      });
    }

    return updatedUser;
  },

  async uploadAvatar(file: File): Promise<AuthUser> {
    const accepted = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!accepted.has(file.type)) throw new Error('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.');
    if (file.size <= 0 || file.size > 2 * 1024 * 1024) throw new Error('Ảnh đại diện phải có kích thước từ 1 byte đến 2 MB.');

    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isJpeg = file.type === 'image/jpeg' && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isPng = file.type === 'image/png' && header.length >= 8 && header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47 && header[4] === 0x0d && header[5] === 0x0a && header[6] === 0x1a && header[7] === 0x0a;
    const isWebp = file.type === 'image/webp' && header.length >= 12 && String.fromCharCode(...header.slice(0, 4)) === 'RIFF' && String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) throw new Error('Nội dung tệp không khớp định dạng ảnh được hỗ trợ.');

    const form = new FormData();
    form.append('file', file, file.name);
    // HttpClient detects FormData and deliberately leaves Content-Type unset so
    // the browser supplies the multipart boundary.
    const data = await httpClient.post<BackendUserPayload>('/auth/me/avatar', form);
    const updatedUser = mapBackendUserToAuthUser(data);
    const session = managementAuthService.getSession();
    if (session) managementAuthService.setSession({ ...session, name: updatedUser.fullName, avatarUrl: updatedUser.avatarUrl });
    return updatedUser;
  },

  /**
   * Real ASP.NET Core Registration with SQL Server
   */
  async register(request: RegisterRequest): Promise<AuthResponse> {
    const emailTrimmed = request.email.trim().toLowerCase();
    if (!emailTrimmed) {
      throw new Error('Email hoặc tên đăng nhập không được để trống.');
    }
    if (!request.fullName?.trim()) {
      throw new Error('Họ và tên không được để trống.');
    }
    if (!request.password) {
      throw new Error('Mật khẩu không được để trống.');
    }
    if (request.password !== request.confirmPassword) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }

    if (isAuthMockTestRuntime) {
      const mockId = `usr-st-${Date.now()}`;
      const mockUser: AuthUser = {
        id: mockId,
        fullName: request.fullName.trim(),
        email: emailTrimmed,
        currentHskLevel: 1,
        streakDays: 0,
        xpPoints: 0,
        roles: ['STUDENT'],
        role: 'STUDENT',
      };

      const mockToken = `mock-jwt-token-${mockId}`;
      authTokenService.setSession({
        accessToken: mockToken,
        expiresAt: Date.now() + 86400000,
      });

      managementAuthService.setSession({
        id: mockUser.id,
        name: mockUser.fullName,
        email: mockUser.email,
        role: 'STUDENT',
        permissions: [],
      });

      setDevStudentIdentity(mockUser.id);

      return {
        success: true,
        message: 'Đăng ký tài khoản thành công! Đang chuyển hướng đến bảng điều khiển...',
        user: mockUser,
        accessToken: mockToken,
      };
    }

    try {
      const response = await fetch(getApiUrl('auth/register'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, application/problem+json',
        },
        credentials: 'include',
        body: JSON.stringify({
          fullName: request.fullName.trim(),
          email: emailTrimmed,
          password: request.password,
          confirmPassword: request.confirmPassword,
        }),
      });

      if (!response.ok) {
        let errorDetail = 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.';
        try {
          const problem = await response.json();
          if (problem.detail) {
            errorDetail = problem.detail;
          } else if (problem.title) {
            errorDetail = problem.title;
          }
          if (problem.errors && typeof problem.errors === 'object') {
            const firstErr = Object.values(problem.errors).flat()[0];
            if (firstErr) errorDetail = String(firstErr);
          }
        } catch {
          // ignore json parse error
        }

        if (response.status === 409) {
          throw new Error('Email này đã được sử dụng. Vui lòng đăng nhập hoặc sử dụng email khác.');
        }

        throw new Error(errorDetail);
      }

      const data = await response.json();

      const authUser = mapBackendUserToAuthUser(data.user);
      if (typeof data.accessToken !== 'string' || !data.accessToken) {
        throw new Error('Máy chủ không trả về phiên đăng nhập hợp lệ.');
      }
      if (authUser.role !== 'STUDENT') {
        throw new Error('Máy chủ trả về vai trò đăng ký không hợp lệ.');
      }
      authTokenService.setSession({
        accessToken: data.accessToken,
        expiresAt: Date.now() + ((data.expiresIn || 900) * 1000),
      });

      // Registration is public and backend assigns STUDENT; never accept a client role.
      syncManagementSession(authUser);

      // Sync student identity
      setDevStudentIdentity(data.user.id);

      return {
        success: true,
        message: 'Đăng ký tài khoản thành công! Đang chuyển hướng đến bảng điều khiển...',
        user: authUser,
        accessToken: data.accessToken,
      };
    } catch (err: unknown) {
      if (err instanceof Error) {
        throw err;
      }
      throw new Error('Không thể kết nối đến máy chủ Backend (http://127.0.0.1:5000). Vui lòng đảm bảo Backend ASP.NET Core đang chạy.');
    }
  },

  /**
   * Forgot password (anti-enumeration protected)
   */
  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const emailTrimmed = email.trim().toLowerCase();
    if (!emailTrimmed || !emailTrimmed.includes('@')) {
      throw new Error('Vui lòng cung cấp địa chỉ email hợp lệ.');
    }

    if (isAuthMockTestRuntime) {
      return {
        success: true,
        message: 'Nếu địa chỉ email tồn tại trên hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi đến hòm thư của bạn.',
      };
    }

    try {
      const response = await fetch(getApiUrl('auth/forgot-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, application/problem+json',
        },
        body: JSON.stringify({ email: emailTrimmed }),
      });

      if (!response.ok) {
        let errorDetail = 'Không thể gửi yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau.';
        try {
          const problem = await response.json();
          if (problem.detail) errorDetail = problem.detail;
          else if (problem.message) errorDetail = problem.message;
          else if (problem.title) errorDetail = problem.title;
        } catch {
          // ignore
        }
        throw new Error(errorDetail);
      }

      const data = await response.json().catch(() => ({}));
      return {
        success: true,
        message: data.message || 'Nếu địa chỉ email tồn tại trên hệ thống, liên kết đặt lại mật khẩu đã được gửi đến hộp thư của bạn.',
      };
    } catch (err: unknown) {
      if (err instanceof Error) throw err;
      throw new Error('Không thể kết nối đến máy chủ Backend.');
    }
  },

  /**
   * Reset password with reset token
   */
  async resetPassword(payload: ResetPasswordRequest): Promise<{ success: boolean; message: string }> {
    const emailTrimmed = payload.email.trim().toLowerCase();
    if (!emailTrimmed || !emailTrimmed.includes('@')) {
      throw new Error('Vui lòng cung cấp địa chỉ email hợp lệ.');
    }
    if (!payload.token || !payload.token.trim()) {
      throw new Error('Mã xác thực đặt lại mật khẩu không được để trống.');
    }
    if (!payload.newPassword) {
      throw new Error('Mật khẩu mới không được để trống.');
    }
    if (!payload.confirmPassword) {
      throw new Error('Mật khẩu xác nhận không được để trống.');
    }
    if (payload.newPassword !== payload.confirmPassword) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }

    if (isAuthMockTestRuntime) {
      return {
        success: true,
        message: 'Đặt lại mật khẩu thành công (Demo Mode)! Bạn có thể đăng nhập bằng mật khẩu mới.',
      };
    }

    try {
      const response = await fetch(getApiUrl('auth/reset-password'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, application/problem+json',
        },
        body: JSON.stringify({
          email: emailTrimmed,
          token: payload.token.trim(),
          newPassword: payload.newPassword,
          confirmPassword: payload.confirmPassword,
        }),
      });

      if (!response.ok) {
        let errorDetail = 'Đặt lại mật khẩu không thành công. Token có thể đã hết hạn hoặc không hợp lệ.';
        try {
          const problem = await response.json();
          if (problem.detail) errorDetail = problem.detail;
          else if (problem.message) errorDetail = problem.message;
          else if (problem.title) errorDetail = problem.title;
          if (problem.errors && typeof problem.errors === 'object') {
            const firstErr = Object.values(problem.errors).flat()[0];
            if (firstErr) errorDetail = String(firstErr);
          }
        } catch {
          // ignore
        }
        throw new Error(errorDetail);
      }

      const data = await response.json().catch(() => ({}));
      return {
        success: true,
        message: data.message || 'Mật khẩu của bạn đã được cập nhật thành công. Vui lòng đăng nhập với mật khẩu mới.',
      };
    } catch (err: unknown) {
      if (err instanceof Error) throw err;
      throw new Error('Không thể kết nối đến máy chủ Backend.');
    }
  },

  async changePassword(payload: ChangePasswordRequest): Promise<{ success: boolean; message: string }> {
    if (!payload.currentPassword || !payload.newPassword || !payload.confirmPassword) {
      throw new Error('Vui lòng nhập đầy đủ mật khẩu hiện tại, mật khẩu mới và mật khẩu xác nhận.');
    }
    if (payload.newPassword !== payload.confirmPassword) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }
    if (isAuthMockTestRuntime) {
      return { success: true, message: 'Đổi mật khẩu thành công.' };
    }

    const response = await httpClient.post<{ message?: string }>(
      'auth/change-password',
      payload,
      { credentials: 'include' }
    );
    return { success: true, message: response?.message || 'Đổi mật khẩu thành công.' };
  },
};
