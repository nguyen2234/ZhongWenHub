import React from 'react';
import { Navigate, useParams, useLocation } from 'react-router-dom';
import type { UserRole } from '../../../types/roles';
import { ROLE_DEFAULT_PATHS } from '../../../types/roles';
import { useAuthContext } from '../../../features/auth/context/AuthContext';

export interface ManagementRouteGuardProps {
  requiredRole?: UserRole | UserRole[];
  strictRole?: boolean;
  children: React.ReactNode;
}

export const ManagementRouteGuard: React.FC<ManagementRouteGuardProps> = ({ requiredRole, children }) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading } = useAuthContext();
  const role = user?.role && (!user.roles?.length || (user.roles.length === 1 && user.roles[0] === user.role))
    ? user.role as UserRole
    : null;

  if (isLoading) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>Đang kiểm tra quyền truy cập...</div>;
  if (!isAuthenticated || !user || !role) return <Navigate to="/login" state={{ from: location }} replace />;
  const allowed = requiredRole ? (Array.isArray(requiredRole) ? requiredRole : [requiredRole]).includes(role) : true;
  if (!allowed) return <Navigate to={ROLE_DEFAULT_PATHS[role]} replace state={{ accessDenied: true }} />;
  return <>{children}</>;
};

export const AdminLegacyContentRedirect: React.FC<{ targetPath: string }> = ({ targetPath }) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading } = useAuthContext();
  if (isLoading) return null;
  if (!isAuthenticated || !user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.role !== 'ADMIN' || (user.roles?.length && (user.roles.length !== 1 || user.roles[0] !== 'ADMIN')))
    return <Navigate to={ROLE_DEFAULT_PATHS[user.role as UserRole] ?? '/dashboard'} replace />;
  return <Navigate to={location.search ? targetPath + location.search : targetPath} replace />;
};

export const AdminLegacyLessonEditorRedirect: React.FC = () => {
  const { lessonId = 'les-8' } = useParams<{ lessonId?: string }>();
  const location = useLocation();
  const { user, isAuthenticated, isLoading } = useAuthContext();
  if (isLoading) return null;
  if (!isAuthenticated || !user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.role !== 'ADMIN' || (user.roles?.length && (user.roles.length !== 1 || user.roles[0] !== 'ADMIN')))
    return <Navigate to={ROLE_DEFAULT_PATHS[user.role as UserRole] ?? '/dashboard'} replace />;
  return <Navigate to={'/management/admin/curriculum/lessons/' + lessonId + '/edit'} replace />;
};
