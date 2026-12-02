import React from 'react';
import { useLocation } from 'react-router-dom';

interface GreenfieldPlaceholderProps {
  title?: string;
  role?: string;
}

export const GreenfieldPlaceholder: React.FC<GreenfieldPlaceholderProps> = ({
  title = 'Greenfield Module',
  role,
}) => {
  const location = useLocation();
  return (
    <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', maxWidth: '720px', margin: '0 auto' }}>
      <p style={{ fontSize: '0.75rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#6b7280' }}>
        ZhongWenHub · Greenfield Foundation {role ? `· ${role}` : ''}
      </p>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 600, margin: '0.5rem 0' }}>{title}</h1>
      <p style={{ color: '#4b5563', fontSize: '0.875rem' }}>
        Route: <code>{location.pathname}</code>
      </p>
      <p style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: '1rem' }}>
        Presentation layer reset complete. Ready for Greenfield Vibe Coding.
      </p>
    </div>
  );
};
