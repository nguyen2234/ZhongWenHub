import React, { useState, useMemo, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ManagementSidebar, ManagementHeader } from '../management/shared/components';
import {
  ADMIN_NAV_GROUPS,
  TEACHER_NAV_GROUPS,
  CONTENT_MANAGER_NAV_GROUPS,
} from '../management/shared/config/navigation.config';
import { managementAuthService } from '../management/shared/services/management-auth.service';
import type { UserRole } from '../types';
import { AdminShell } from '../management/admin/shell/AdminShell';
import '../management/teacher/components/teacher-theme.css';
import '../management/content-manager/components/content-manager-theme.css';

export const ManagementLayout: React.FC = () => {
  const isAdmin = useLocation().pathname.startsWith('/management/admin');
  return isAdmin ? <AdminShell /> : <OtherManagementLayout />;
};

const OtherManagementLayout: React.FC = () => {
  const [session, setSession] = useState(() => managementAuthService.getSession());

  useEffect(() => {
    return managementAuthService.subscribe((updated) => setSession(updated));
  }, []);

  const location = useLocation();

  const currentRole: UserRole = useMemo(() => {
    const path = location.pathname;
    if (path.startsWith('/management/teacher')) return 'TEACHER';
    if (path.startsWith('/management/content-manager')) return 'CONTENT_MANAGER';
    if (path.startsWith('/management/admin')) return 'ADMIN';
    return session?.role || 'ADMIN';
  }, [location.pathname, session?.role]);

  // Sidebar expanded / collapsed state (persisted or auto-collapsed on tablet)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024 && window.innerWidth < 1280;
    }
    return false;
  });

  // Mobile drawer open state (< 1024px)
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Handle window resizing
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isMobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileOpen(false);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMobileOpen]);

  const navGroups = useMemo(() => {
    switch (currentRole) {
      case 'CONTENT_MANAGER':
        return CONTENT_MANAGER_NAV_GROUPS;
      case 'TEACHER':
        return TEACHER_NAV_GROUPS;
      default:
        return ADMIN_NAV_GROUPS;
    }
  }, [currentRole]);

  return (
    <div
      className="management-layout-root"
      data-management-role={currentRole}
      style={{
        display: 'flex',
        minHeight: '100dvh',
        backgroundColor: 'var(--background)',
        width: '100%',
        position: 'relative',
      }}
    >
      {/* Mobile Backdrop Overlay (< 1024px) */}
      {isMobileOpen && (
        <div
          data-testid="management-mobile-backdrop"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            zIndex: 49,
            transition: 'opacity 0.2s ease',
            overscrollBehavior: 'none',
            touchAction: 'none',
          }}
        />
      )}

      {/* Shared Management Sidebar */}
      <ManagementSidebar
        currentRole={currentRole}
        groups={navGroups}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        isMobileOpen={isMobileOpen}
        onMobileClose={() => setIsMobileOpen(false)}
        onRoleChange={(role) => managementAuthService.switchRole(role)}
      />

      {/* Main Management Workspace */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          backgroundColor: 'var(--background)',
        }}
      >
        {/* Top Minimal Header */}
        <ManagementHeader
          currentRole={currentRole}
          isCollapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
          onMobileToggle={() => setIsMobileOpen((prev) => !prev)}
          userName={session?.name || 'Quản trị viên'}
          userEmail={session?.email || 'admin@zhongwenhub.edu.vn'}
        />

        {/* Content Viewport */}
        <main
          style={{
            flex: 1,
            padding: 'clamp(16px, 2.5vw, 28px)',
            width: '100%',
            maxWidth: '1680px',
            margin: '0 auto',
            boxSizing: 'border-box',
          }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default ManagementLayout;
