import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, Menu, X } from 'lucide-react';
import { ADMIN_NAV_GROUPS } from '../../shared/config/navigation.config';
import { PortalSwitcher } from '../../shared/components/PortalSwitcher';
import { managementAuthService } from '../../shared/services/management-auth.service';
import { authService } from '../../../features/auth/services/authService';
import { useAuthContext } from '../../../features/auth/context/AuthContext';
import './admin-shell.css';

export function AdminShell() {
  const [session, setSession] = useState(() => managementAuthService.getSession());
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const activeItem = ADMIN_NAV_GROUPS.flatMap(group => group.items).find(item => location.pathname === item.path || location.pathname.startsWith(item.path + '/'));
  const activeGroup = ADMIN_NAV_GROUPS.find(group => group.items.some(item => item.id === activeItem?.id));
  const displayName = user?.fullName || session?.name || user?.email || 'Quản trị viên';

  useEffect(() => managementAuthService.subscribe(setSession), []);
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileOpen(false); };
    document.addEventListener('keydown', close);
    return () => { document.body.style.overflow = previous; document.removeEventListener('keydown', close); };
  }, [mobileOpen]);

  return <div className={`admin-shell ${collapsed ? 'admin-shell--collapsed' : ''}`}>
    {mobileOpen && <button className="admin-shell__scrim" type="button" aria-label="Đóng điều hướng" onClick={() => setMobileOpen(false)} />}
    <aside className={`admin-shell__rail ${mobileOpen ? 'admin-shell__rail--open' : ''}`} aria-label="Điều hướng quản trị">
      <div className="admin-shell__brand">
        <Link to="/management/admin/dashboard" className="admin-shell__brand-link" aria-label="ZhongWenHub quản trị" onClick={() => setMobileOpen(false)}>
          <span className="admin-shell__monogram">中</span><span className="admin-shell__brand-copy"><strong>ZhongWenHub</strong><small>KHÔNG GIAN QUẢN TRỊ</small></span>
        </Link>
        <button className="admin-shell__mobile-close" type="button" aria-label="Đóng điều hướng" onClick={() => setMobileOpen(false)}><X size={19} /></button>
      </div>
      <nav className="admin-shell__nav" aria-label="Chức năng quản trị">
        {ADMIN_NAV_GROUPS.map(group => <div className="admin-shell__group" key={group.id}>
          <div className="admin-shell__group-label">{group.title}</div>
          {group.items.map(item => <NavLink key={item.id} to={item.path} title={collapsed ? item.label : undefined} onClick={() => setMobileOpen(false)} className={({ isActive }) => `admin-shell__link ${isActive ? 'admin-shell__link--active' : ''}`} end={item.path.endsWith('/dashboard')}>
            <span className="admin-shell__link-icon">{item.icon}</span><span className="admin-shell__link-label">{item.label}</span>
            {item.badge && <span className="admin-shell__badge">{item.badge}</span>}
          </NavLink>)}
        </div>)}
      </nav>
      <div className="admin-shell__rail-foot"><div className="admin-shell__mobile-portal"><PortalSwitcher /></div><Link to="/dashboard" className="admin-shell__student" aria-label="Cổng học viên" onClick={() => setMobileOpen(false)}><ArrowLeft size={17} /><span>Cổng học viên</span></Link><button type="button" className="admin-shell__collapse" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Mở rộng điều hướng' : 'Thu gọn điều hướng'}><span>{collapsed ? 'Mở rộng' : 'Thu gọn'}</span></button></div>
    </aside>
    <div className="admin-shell__workspace">
      <header className="admin-shell__header">
        <button className="admin-shell__menu" type="button" aria-label="Mở điều hướng" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={22} /></button>
        <div className="admin-shell__location"><span>{activeGroup?.title || 'QUẢN TRỊ'}</span><strong>{activeItem?.label || 'Không gian quản trị'}</strong></div>
        <div className="admin-shell__header-actions"><PortalSwitcher /><span className="admin-shell__identity" title={user?.email || session?.email || ''}>{displayName}</span><button className="admin-shell__logout" type="button" aria-label="Đăng xuất" title="Đăng xuất" onClick={async () => { await authService.logout(); navigate('/login'); }}><LogOut size={18} /></button></div>
      </header>
      <main className="admin-shell__main"><Outlet /></main>
    </div>
  </div>;
}
