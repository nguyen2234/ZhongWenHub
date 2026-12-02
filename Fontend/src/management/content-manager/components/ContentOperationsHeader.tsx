import type { ReactNode } from 'react';
import './content-operations.css';

type Props = { section: string; title: string; description: string; status?: ReactNode; action?: ReactNode };
export function ContentOperationsHeader({ section, title, description, status, action }: Props) {
  return <header className="co-header"><div className="co-header-copy"><span className="co-eyebrow">HỌC LIỆU / {section}</span><div className="co-title-line"><h1>{title}</h1>{status}</div><p>{description}</p></div>{action && <div className="co-header-action">{action}</div>}</header>;
}
