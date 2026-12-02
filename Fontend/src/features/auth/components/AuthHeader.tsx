export interface AuthHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
}

export function AuthHeader({ title, subtitle, badge }: AuthHeaderProps) {
  return (
    <header className="auth-form-heading">
      {badge && <span className="auth-form-kicker">{badge}</span>}
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}
