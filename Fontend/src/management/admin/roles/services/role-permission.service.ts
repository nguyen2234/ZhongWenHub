import type {
  RoleDetail,
  SystemRoleCode,
} from '../types/role-permission.types';
import { authTokenService } from '../../../../core/api/client/auth-token.service';

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  const cleanBase = base.replace(/\/+$/, '');
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  return `${cleanBase}/${cleanEndpoint}`;
}

let INITIAL_ROLES: RoleDetail[] = [
  {
    id: 'role-admin',
    code: 'ADMIN',
    name: 'Quản trị viên',
    description: 'Toàn quyền điều hành, giám sát hoạt động và cấu hình nền tảng ZhongWenHub.',
    systemRole: true,
    userCount: 0,
    permissions: [],
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  },
  {
    id: 'role-teacher',
    code: 'TEACHER',
    name: 'Giáo viên',
    description: 'Giảng dạy, quản lý tài liệu học tập, soạn đề thi và chấm điểm bài tập học viên.',
    systemRole: true,
    userCount: 0,
    permissions: [],
    createdAt: '2024-01-15T00:00:00Z',
    updatedAt: '2024-03-20T10:30:00Z',
  },
  {
    id: 'role-content-manager',
    code: 'CONTENT_MANAGER',
    name: 'Quản lý học liệu & Kiểm duyệt',
    description: 'Chuyên trách kho học liệu HSK, ngân hàng câu hỏi, phê duyệt bài học, tự xuất bản và xử lý lỗi từ Support.',
    systemRole: true,
    userCount: 0,
    permissions: [],
    createdAt: '2024-03-01T00:00:00Z',
    updatedAt: '2024-03-20T11:00:00Z',
  },
  {
    id: 'role-student',
    code: 'STUDENT',
    name: 'Học viên',
    description: 'Học tập các bài giảng HSK, luyện phát âm, làm bài tập và gửi yêu cầu trợ giúp.',
    systemRole: true,
    userCount: 0,
    permissions: [],
    createdAt: '2024-01-10T00:00:00Z',
    updatedAt: '2024-03-01T09:00:00Z',
  },
];

class RolePermissionService {
  getRoles(): RoleDetail[] {
    return INITIAL_ROLES.map((role) => ({ ...role, permissions: [] }));
  }

  getRoleByCode(code: SystemRoleCode): RoleDetail | undefined {
    const role = INITIAL_ROLES.find((r) => r.code === code);
    return role ? { ...role, permissions: [] } : undefined;
  }

  public async syncFromBackend(): Promise<{ success: boolean; error?: string }> {
    try {
      const token = authTokenService.getAccessToken();
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(getApiUrl('admin/users/roles'), {
        headers,
        credentials: 'include',
      });

      if (!res.ok) return { success: false, error: 'HTTP ' + res.status };

      const roles = await res.json();
      if (Array.isArray(roles) && roles.length > 0) {
        roles.forEach((r: any) => {
          const found = INITIAL_ROLES.find((ir) => ir.code === r.name);
          if (found) {
            found.userCount = r.userCount ?? found.userCount;
            if (r.description) found.description = r.description;
          }
        });
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message };
    }
  }

  public async updateRoleDescription(roleCode: SystemRoleCode, description: string): Promise<RoleDetail> {
    const token = authTokenService.getAccessToken();
    if (!token) {
      throw new Error('Yêu cầu phiên đăng nhập quản trị viên để cập nhật vai trò.');
    }

    const res = await fetch(getApiUrl(`admin/users/roles/${roleCode}/description`), {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      credentials: 'include',
      body: JSON.stringify({ description }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.detail || errData?.message || 'Không thể lưu mô tả vai trò trên máy chủ.');
    }

    const index = INITIAL_ROLES.findIndex((r) => r.code === roleCode);
    if (index === -1) {
      throw new Error(`Không tìm thấy vai trò với mã: ${roleCode}`);
    }

    if (roleCode === 'ADMIN') {
      return { ...INITIAL_ROLES[index], permissions: [] };
    }

    const updatedRole: RoleDetail = {
      ...INITIAL_ROLES[index],
      description: description.trim(),
      updatedAt: new Date().toISOString(),
    };

    INITIAL_ROLES[index] = updatedRole;
    return { ...updatedRole, permissions: [] };
  }
}

export const adminRolePermissionService = new RolePermissionService();
