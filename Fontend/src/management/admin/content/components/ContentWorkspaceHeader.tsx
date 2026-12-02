import type { ReactNode } from 'react';
import './content-workspace.css';

export function ContentWorkspaceHeader({ title, subtitle, actions, breadcrumb }: { title: string; subtitle?: string; actions?: ReactNode; breadcrumb?: ReactNode }) {
  return <header className="cw-header">
    <div className="cw-heading">{breadcrumb && <nav className="cw-breadcrumb" aria-label="Vị trí hiện tại">{breadcrumb}</nav>}<span className="cw-kicker">HỌC LIỆU / BIÊN TẬP</span><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {actions && <div className="cw-header-actions">{actions}</div>}
  </header>;
}
export function ContentWorkspaceMetric({ title, value, icon }: { title: string; value: ReactNode; icon?: ReactNode }) {
  return <div className="cw-metric"><span className="cw-metric-title">{title}</span><strong>{value}</strong><span className="cw-metric-icon" aria-hidden="true">{icon}</span></div>;
}
