import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  ChevronDown,
  User,
  Settings,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  LifeBuoy,
  KeyRound,
} from 'lucide-react';
import type { UserRole } from '../../../types';
import { authService } from '../../../features/auth/services/authService';
import { useAuthContext } from '../../../features/auth/context/AuthContext';
import { PortalSwitcher, getActivePortalLabel } from './PortalSwitcher';
import { NotificationBell } from '../../../features/notifications/components/NotificationBell';

export interface ManagementHeaderProps {
  currentRole: UserRole;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onMobileToggle?: () => void;
  userName?: string;
  userEmail?: string;
}

export const ManagementHeader: React.FC<ManagementHeaderProps> = ({
  currentRole,
  isCollapsed = false,
  onToggleCollapse,
  onMobileToggle,
  userName = '',
  userEmail = '',
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const effectiveUserName = user?.fullName || userName || user?.email || 'Người dùng';
  const effectiveUserEmail = user?.email || userEmail || '';

  const userInitials = (effectiveUserName || 'U')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(-2)
    .join('')
    .toUpperCase();
  const canAccessAdminSettings =
    user?.role === 'ADMIN' || Boolean(user?.roles?.includes('ADMIN'));
  const activePortalLabel = getActivePortalLabel(location.pathname);

  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Compute breadcrumb hierarchy matching the reorganized sitemap
  const breadcrumb = useMemo(() => {
    const path = location.pathname;
    // Content Manager routes
    if (path.includes('/content-manager/dashboard')) return { group: 'Tổng quan', title: 'Dashboard Học liệu', link: '/management/content-manager/dashboard' };
    if (path.includes('/content-manager/hsk-repository')) return { group: 'Học liệu & Biên tập', title: 'Kho HSK', link: '/management/content-manager/hsk-repository' };
    if (path.includes('/content-manager/curriculum/lessons/') && path.includes('/edit')) return { group: 'Học liệu & Biên tập', title: 'Giáo trình / Biên tập bài học', link: path };
    if (path.includes('/content-manager/lesson-editor')) return { group: 'Học liệu & Biên tập', title: 'Giáo trình / Biên tập bài học', link: path };
    if (path.includes('/content-manager/curriculum')) return { group: 'Học liệu & Biên tập', title: 'Giáo trình', link: '/management/content-manager/curriculum' };
    if (path.includes('/content-manager/grammar')) return { group: 'Học liệu & Biên tập', title: 'Ngữ pháp', link: '/management/content-manager/grammar' };
    if (path.includes('/content-manager/question-bank') || path.includes('/content-manager/exercises')) return { group: 'Học liệu & Biên tập', title: 'Ngân hàng câu hỏi', link: '/management/content-manager/question-bank' };
    if (path.includes('/content-manager/exams')) return { group: 'Học liệu & Biên tập', title: 'Kho đề thi', link: '/management/content-manager/exams' };
    if (path.includes('/content-manager/videos')) return { group: 'Học liệu & Biên tập', title: 'Học liệu video', link: '/management/content-manager/videos' };
    if (path.includes('/content-manager/moderation')) return { group: 'Kiểm duyệt & Vận hành', title: 'Kiểm duyệt & Xuất bản', link: '/management/content-manager/moderation' };
    if (path.includes('/content-manager/issues')) return { group: 'Kiểm duyệt & Vận hành', title: 'Báo cáo lỗi học liệu', link: '/management/content-manager/issues' };
    if (path.includes('/content-manager/audit-history')) return { group: 'Kiểm duyệt & Vận hành', title: 'Lịch sử phiên bản', link: '/management/content-manager/audit-history' };
    if (path.includes('/content-manager/quality-metrics')) return { group: 'Kiểm duyệt & Vận hành', title: 'Thống kê chất lượng', link: '/management/content-manager/quality-metrics' };

    // Teacher routes (resolve before generic Admin paths such as /settings).
    if (path.includes('/teacher/dashboard')) return { group: 'Tổng quan', title: 'Tổng quan giảng dạy', link: '/management/teacher/dashboard' };
    if (path.includes('/teacher/calendar')) return { group: 'Tổng quan', title: 'Lịch giảng dạy', link: '/management/teacher/calendar' };
    if (path.includes('/teacher/classes')) return { group: 'Quản lý giảng dạy', title: 'Lớp học của tôi', link: '/management/teacher/classes' };
    if (path.includes('/teacher/students')) return { group: 'Quản lý giảng dạy', title: 'Học viên', link: '/management/teacher/students' };
    if (path.includes('/teacher/packages')) return { group: 'Quản lý giảng dạy', title: 'Gói dạy học', link: '/management/teacher/packages' };
    if (path.includes('/teacher/curricula')) return { group: 'Nghiệp vụ chuyên môn', title: 'Giáo trình', link: '/management/teacher/curricula' };
    if (path.includes('/teacher/lessons')) return { group: 'Nghiệp vụ chuyên môn', title: 'Giáo trình & soạn bài', link: '/management/teacher/lessons' };
    if (path.includes('/teacher/assignments')) return { group: 'Nghiệp vụ chuyên môn', title: 'Bài tập giao lớp', link: '/management/teacher/assignments' };
    if (path.includes('/teacher/grading')) return { group: 'Nghiệp vụ chuyên môn', title: 'Chấm điểm & nhận xét', link: '/management/teacher/grading' };
    if (path.includes('/teacher/ai-analytics') || path.includes('/teacher/ai-workspace')) return { group: 'Hỗ trợ chuyên môn', title: 'AI Phân tích', link: '/management/teacher/ai-analytics' };
    if (path.includes('/teacher/support')) return { group: 'Hỗ trợ', title: 'Hỗ trợ vận hành', link: '/management/teacher/support' };
    if (path.includes('/teacher/settings')) return { group: 'Tài khoản', title: 'Cài đặt cá nhân', link: '/management/teacher/settings' };

    // Group: Người dùng & Tổ chức (Admin)
    if (path.includes('/users')) return { group: 'Người dùng & Tổ chức', title: 'Quản lý người dùng', link: '/management/admin/users' };
    if (path.includes('/teachers')) return { group: 'Người dùng & Tổ chức', title: 'Đội ngũ Giáo viên', link: '/management/admin/teachers' };
    if (path.includes('/roles')) return { group: 'Người dùng & Tổ chức', title: 'Vai trò & Phân quyền', link: '/management/admin/roles' };

    // Group: Trí tuệ nhân tạo (Admin)
    if (path.includes('/ai-management')) return { group: 'Trí tuệ nhân tạo', title: 'Trợ lý AI Tutor', link: '/management/admin/ai-management' };

    // Group: Vận hành & Hệ thống (Admin)
    if (path.includes('/vip-plans')) return { group: 'Vận hành & Hệ thống', title: 'Quản lý gói VIP', link: '/management/admin/vip-plans' };
    if (path.includes('/teaching-packages')) return { group: 'Vận hành & Hệ thống', title: 'Quản lý gói dạy học', link: '/management/admin/teaching-packages' };
    if (path.includes('/support-requests')) return { group: 'Vận hành & Hệ thống', title: 'Hỗ trợ vận hành', link: '/management/admin/support-requests' };
    if (path.includes('/settings')) return { group: 'Vận hành & Hệ thống', title: 'Cấu hình hệ thống', link: '/management/admin/settings' };

    // Default: Dashboard
    return {
      group: 'Tổng quan',
      title: currentRole === 'CONTENT_MANAGER' ? 'Dashboard Học liệu' : 'Dashboard',
      link: currentRole === 'CONTENT_MANAGER' ? '/management/content-manager/dashboard' : `/management/${currentRole.toLowerCase()}/dashboard`,
    };
  }, [location.pathname, currentRole]);

  return (
    <header
      className="management-header-root"
      style={{
        height: 'var(--app-header-height)',
        backgroundColor: 'var(--surface)',
        borderBottom: '1px solid var(--border)',
        padding: '0 var(--space-6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        zIndex: 'var(--z-header)',
        boxShadow: 'none',
      }}
    >
      {/* =====================================================================
          LEFT: SIDEBAR TOGGLE & BREADCRUMB HIERARCHY
          ===================================================================== */}
      <div className="management-header-leading" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', minWidth: 0 }}>
        {/* Mobile Hamburger Trigger (< 1024px) */}
        <button
          type="button"
          onClick={onMobileToggle}
          aria-label="Mở menu quản trị"
          className="header-mobile-toggle"
          style={{
            display: 'none',
            background: 'none',
            border: 'none',
            padding: '8px',
            color: 'var(--foreground)',
            cursor: 'pointer',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <Menu size={20} />
        </button>

        {/* Desktop Collapse / Expand Icon Button (>= 1024px) */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
          className="header-desktop-toggle"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '32px',
            height: '32px',
            background: 'none',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--muted)',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          title={isCollapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
        >
          {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>

        {/* Structured Breadcrumb */}
        <nav
          className="management-breadcrumb"
          aria-label="Breadcrumb"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: 'var(--text-xs)',
            minWidth: 0,
          }}
        >
          <span
            style={{
              color: 'var(--muted)',
              whiteSpace: 'nowrap',
              fontWeight: 500,
            }}
            className="breadcrumb-prefix"
          >
            Quản trị {currentRole}
          </span>
          <span style={{ color: 'var(--muted)', opacity: 0.5 }} className="breadcrumb-separator">
            /
          </span>
          <span
            style={{
              color: 'var(--muted)',
              whiteSpace: 'nowrap',
              fontWeight: 500,
            }}
            className="breadcrumb-group"
          >
            {breadcrumb.group}
          </span>
          <span style={{ color: 'var(--muted)', opacity: 0.5 }} className="breadcrumb-separator">/</span>
          <span
            className="management-breadcrumb-title"
            style={{
              fontWeight: 600,
              color: 'var(--foreground)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {breadcrumb.title}
          </span>
        </nav>
      </div>

      {/* =====================================================================
          RIGHT: ENVIRONMENT BADGE, SEARCH, NOTIFICATIONS, USER MENU
          ===================================================================== */}
      <div className="management-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>

        {/* Search Shortcut */}
        <div
          className="header-search-btn"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '5px 12px',
            backgroundColor: 'var(--background)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-full)',
            color: 'var(--muted)',
            fontSize: '12px',
            cursor: 'pointer',
          }}
          onClick={() => {
            const input = document.querySelector('input[placeholder*="Tìm nhanh"]') as HTMLInputElement;
            if (input) input.focus();
          }}
          title="Tìm nhanh trong console (Ctrl + K)"
        >
          <Search size={13} />
          <span>Tìm nhanh...</span>
          <kbd
            style={{
              padding: '1px 5px',
              fontSize: '10px',
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              borderRadius: '4px',
              fontFamily: 'var(--font-mono)',
            }}
          >
            ⌘K
          </kbd>
        </div>

        {/* Support Report Entry (All Management Roles) */}
        <button
          type="button"
          className="management-header-report"
          onClick={() => navigate('/support')}
          title="Gửi báo cáo sự cố & xem phản hồi"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            height: '34px',
            padding: '0 10px',
            borderRadius: 'var(--radius-full)',
            border: '1px solid var(--border-strong)',
            backgroundColor: 'var(--surface)',
            color: 'var(--foreground)',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <LifeBuoy size={14} />
          <span className="hidden md:inline management-header-report-label">Báo cáo sự cố</span>
        </button>

        {/* Real-time Notifications Bell */}
        <NotificationBell />

        {/* User Account Menu */}
        <div style={{ position: 'relative' }} ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setIsUserMenuOpen((prev) => !prev)}
            aria-label={`Tài khoản ${effectiveUserName} - ${activePortalLabel}`}
            data-testid="profile-menu-trigger"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '4px 8px 4px 4px',
              background: 'none',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-full)',
              cursor: 'pointer',
              transition: 'background-color 0.15s ease',
            }}
            className="user-profile-btn"
          >
            {/* Avatar Badge with Viettel Red */}
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--primary)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '11px',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {userInitials}
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                lineHeight: 1.1,
              }}
              className="user-profile-info"
            >
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--foreground)' }}>
                {effectiveUserName}
              </span>
              <span style={{ fontSize: '10px', color: 'var(--muted)', fontWeight: 500 }}>
                {activePortalLabel}
              </span>
            </div>

            <ChevronDown size={14} style={{ color: 'var(--muted)' }} />
          </button>

          {/* User Dropdown */}
          {isUserMenuOpen && (
            <div
              role="menu"
              data-testid="profile-menu-dropdown"
              style={{
                position: 'absolute',
                right: 0,
                top: '46px',
                width: 'min(276px, calc(100vw - 24px))',
                maxHeight: 'calc(100dvh - 80px)',
                overflowY: 'auto',
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-xl)',
                boxShadow: '0 12px 30px rgba(15, 23, 42, 0.12)',
                padding: 'var(--space-2)',
                zIndex: 70,
              }}
            >
              {/* Account Meta */}
              <div
                style={{
                  padding: '8px 10px',
                  borderBottom: '1px solid var(--border)',
                  marginBottom: '6px',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--foreground)' }}>
                  {effectiveUserName}
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: 'var(--muted)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {effectiveUserEmail}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                  <span
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 'var(--radius-full)',
                      backgroundColor: 'var(--primary-light)',
                      color: 'var(--primary)',
                    }}
                  >
                    {currentRole === 'CONTENT_MANAGER'
                      ? 'QUẢN LÝ HỌC LIỆU'
                      : currentRole === 'TEACHER'
                        ? 'GIÁO VIÊN'
                        : 'QUẢN TRỊ VIÊN'}
                  </span>
                  <span
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 'var(--radius-full)',
                      backgroundColor: '#ecfdf5',
                      color: '#047857',
                    }}
                  >
                    {activePortalLabel}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(false);
                  navigate('/profile');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: '100%',
                  padding: '8px 10px',
                  background: 'none',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '12px',
                  color: 'var(--foreground)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
                className="dropdown-item"
              >
                <User size={14} style={{ color: 'var(--muted)' }} />
                <span>Hồ sơ cá nhân</span>
              </button>

              <Link
                to={canAccessAdminSettings ? '/management/admin/settings' : '/settings'}
                onClick={() => setIsUserMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: '100%',
                  padding: '8px 10px',
                  background: 'none',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '12px',
                  color: 'var(--foreground)',
                  cursor: 'pointer',
                  textDecoration: 'none',
                }}
                className="dropdown-item"
              >
                <Settings size={14} style={{ color: 'var(--muted)' }} />
                <span>{canAccessAdminSettings ? 'Cài đặt hệ thống' : 'Cài đặt tài khoản'}</span>
              </Link>

              <Link
                to="/change-password"
                onClick={() => setIsUserMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: '100%',
                  padding: '8px 10px',
                  background: 'none',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '12px',
                  color: 'var(--foreground)',
                  cursor: 'pointer',
                  textDecoration: 'none',
                }}
                className="dropdown-item"
              >
                <KeyRound size={14} style={{ color: 'var(--muted)' }} />
                <span>Đổi mật khẩu</span>
              </Link>

              <PortalSwitcher
                variant="menu"
                onPortalChange={() => setIsUserMenuOpen(false)}
              />

              <div style={{ height: '1px', backgroundColor: 'var(--border)', margin: '4px 0' }} />

              <button
                type="button"
                onClick={async () => {
                  setIsUserMenuOpen(false);
                  await authService.logout();
                  navigate('/login');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  width: '100%',
                  padding: '8px 10px',
                  background: 'none',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '12px',
                  color: 'var(--danger)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontWeight: 600,
                }}
                className="dropdown-item danger"
              >
                <LogOut size={14} />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .header-desktop-toggle:hover,
        .notify-btn:hover,
        .user-profile-btn:hover {
          background-color: var(--surface-hover);
        }
        .dropdown-item:hover {
          background-color: var(--surface-hover);
        }
        .dropdown-item.danger:hover {
          background-color: rgba(239, 68, 68, 0.08);
        }
        @media (max-width: 1023px) {
          .header-mobile-toggle {
            display: inline-flex !important;
          }
          .header-desktop-toggle {
            display: none !important;
          }
          .header-search-btn {
            display: none !important;
          }
          .breadcrumb-prefix,
          .breadcrumb-separator,
          .breadcrumb-group {
            display: none !important;
          }
        }
        @media (max-width: 640px) {
          .env-indicator-pill {
            display: none !important;
          }
          .user-profile-info {
            display: none !important;
          }
        }
      `}</style>
    </header>
  );
};

export default ManagementHeader;
