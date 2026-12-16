import React from 'react';
import { StickerIllustration } from '../../../design-system';

interface AITutorFloatingButtonProps {
  onClick: () => void;
  hasContext?: boolean;
}

export const AITutorFloatingButton: React.FC<AITutorFloatingButtonProps> = ({
  onClick,
  hasContext,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ai-tutor-floating-btn"
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 45,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 18px 8px 12px',
        borderRadius: 'var(--radius-full)',
        backgroundColor: 'var(--student-primary)',
        color: '#ffffff',
        border: 'none',
        fontSize: 'var(--text-sm)',
        fontWeight: 700,
        cursor: 'pointer',
        boxShadow: 'none',
        transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = 'none';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
      }}
      title="Mở Trợ giảng AI ZhongWen"
    >
      <StickerIllustration name="aiTutor" size="xs" decorative />
      <span>Hỏi AI</span>
      {hasContext && (
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: 'var(--radius-full)',
            backgroundColor: 'var(--warning)',
            boxShadow: '0 0 6px var(--warning)',
          }}
          title="Đang có ngữ cảnh học tập"
        />
      )}
    </button>
  );
};
