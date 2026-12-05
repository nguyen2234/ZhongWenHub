import React from 'react';

interface StudentBrandLockupProps {
  compact?: boolean;
}

export const StudentBrandLockup: React.FC<StudentBrandLockupProps> = ({ compact = false }) => (
  <span className={`student-brand-lockup${compact ? ' is-compact' : ''}`}>
    <span className="student-brand-mark" aria-hidden="true">华</span>
    {!compact && <span className="student-brand-copy">
      <span className="student-brand-name">ZhongWenHub</span>
      <span className="student-brand-tagline">Học tiếng Trung dễ dàng</span>
    </span>}
  </span>
);
