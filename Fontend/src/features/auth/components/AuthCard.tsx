import type { CSSProperties, ReactNode } from 'react';

export interface AuthCardProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function AuthCard({ children, className = '', style }: AuthCardProps) {
  return <section className={`auth-card ${className}`.trim()} style={style}>{children}</section>;
}
