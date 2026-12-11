import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthContext } from '../../features/auth/context/AuthContext';
import { ROLE_DEFAULT_PATHS } from '../../types/roles';
import '../../layouts/student-shell.css';

interface StudentRouteGuardProps {
  applyThemeScope?: boolean;
}

export const StudentRouteGuard: React.FC<StudentRouteGuardProps> = ({ applyThemeScope = false }) => {
  const location = useLocation();
  const { user, isAuthenticated, isLoading } = useAuthContext();

  if (isLoading) {
    return (
      <div
        className={applyThemeScope ? 'student-theme-scope' : undefined}
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--background)',
          color: 'var(--muted)',
          fontSize: '14px',
        }}
      >
        Đang xác thực phiên đăng nhập...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const isSingleStudent = user?.role === 'STUDENT' && (!user.roles?.length || (user.roles.length === 1 && user.roles[0] === 'STUDENT'));
  if (!isSingleStudent) {
    const role = user?.role as keyof typeof ROLE_DEFAULT_PATHS | undefined;
    return <Navigate to={role && ROLE_DEFAULT_PATHS[role] ? ROLE_DEFAULT_PATHS[role] : '/login'} replace state={{ accessDenied: true }} />;
  }

  if (applyThemeScope) {
    return (
      <div className="student-theme-scope" style={{ minHeight: '100dvh' }}>
        <Outlet />
      </div>
    );
  }

  return <Outlet />;
};
