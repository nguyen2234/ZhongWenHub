export type UserRole = 'ADMIN' | 'CONTENT_MANAGER' | 'TEACHER' | 'STUDENT';

export interface RouteRoleConfig {
  role: UserRole;
  defaultPath: string;
}

export const ROLE_DEFAULT_PATHS: Record<UserRole, string> = {
  ADMIN: '/management/admin/dashboard',
  CONTENT_MANAGER: '/management/content-manager/dashboard',
  TEACHER: '/management/teacher/dashboard',
  STUDENT: '/dashboard',
};
