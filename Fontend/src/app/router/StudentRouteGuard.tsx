import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthContext } from '../../features/auth/context/AuthContext';
import '../../layouts/student-shell.css';

interface StudentRouteGuardProps {
  applyThemeScope?: boolean;
}

export const StudentRouteGuard: React.FC<StudentRouteGuardProps> = ({ applyThemeScope = false }) => {
  const location = useLocation();
  const { isAuthenticated, isLoading } = useAuthContext();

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

  if (applyThemeScope) {
    return (
      <div className="student-theme-scope" style={{ minHeight: '100dvh' }}>
        <Outlet />
      </div>
    );
  }

  return <Outlet />;
};
