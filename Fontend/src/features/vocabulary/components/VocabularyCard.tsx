import React from 'react';
import { Bookmark, Check, BookOpen } from 'lucide-react';
import { type VocabularyItem, type UserVocabularyState } from '../types';
import { AudioPlayerButton } from '../../lesson/components/AudioPlayerButton';
import { HSKLevel } from '../../../design-system';

interface VocabularyCardProps {
  vocabulary: VocabularyItem;
  userState?: UserVocabularyState;
  isSaved?: boolean;
  onToggleSave?: (vocab: VocabularyItem) => void;
  onClick: () => void;
}

export const VocabularyCard: React.FC<VocabularyCardProps> = ({
  vocabulary,
  userState,
  isSaved = false,
  onToggleSave,
  onClick,
}) => {
  const isMastered = userState?.status === 'mastered';
  const saved = isSaved || Boolean(userState);
  const firstExample = vocabulary.examples[0];

  return (
    <div
      onClick={onClick}
      style={{
        padding: 'var(--space-4)',
        borderRadius: 'var(--radius-xl)',
        backgroundColor: 'var(--surface)',
        border: saved ? '1.5px solid var(--primary)' : '1px solid var(--border)',
        boxShadow: saved ? '0 2px 10px rgba(230, 0, 18, 0.06)' : '0 1px 4px rgba(0, 0, 0, 0.02)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 'var(--space-3)',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        position: 'relative',
      }}
    >
      {/* Top badges: HSK level, status & save toggle */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <HSKLevel level={vocabulary.hskLevel} />
          <span style={{ fontSize: '11px', color: 'var(--muted)', fontWeight: 500 }}>
            {vocabulary.wordType}
          </span>
        </div>

        {/* Status badge & Bookmark toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {isMastered ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--success-bg)',
                color: 'var(--success)',
                fontSize: '10px',
                fontWeight: 700,
              }}
            >
              <Check size={12} />
              <span>Đã thuộc</span>
            </span>
          ) : saved ? (
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--primary-light)',
                color: 'var(--primary)',
                fontSize: '10px',
                fontWeight: 700,
              }}
            >
              Đã lưu
            </span>
          ) : (
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                backgroundColor: 'var(--neutral-bg)',
                color: 'var(--muted)',
                fontSize: '10px',
                fontWeight: 600,
              }}
            >
              Từ mới
            </span>
          )}
          {onToggleSave && (
            <button
              type="button"
              aria-label={saved ? 'Bỏ lưu từ vựng' : 'Lưu từ vựng'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(vocabulary);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '28px',
                height: '28px',
                borderRadius: 'var(--radius-full)',
                border: '1px solid var(--border)',
                backgroundColor: saved ? 'var(--primary-light)' : 'var(--surface)',
                color: saved ? 'var(--primary)' : 'var(--muted)',
                cursor: 'pointer',
              }}
            >
              <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      {/* Main Core: 1. Hanzi -> 2. Pinyin -> 3. Vietnamese */}
      <div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-2)' }}>
            <span
              style={{
                fontFamily: 'var(--font-hanzi)',
                fontSize: 'var(--hanzi-card)',
                fontWeight: 700,
                color: 'var(--foreground)',
                letterSpacing: '0.02em',
                lineHeight: 1.1,
              }}
            >
              {vocabulary.hanzi}
            </span>
            <span
              style={{
                fontSize: 'var(--text-base)',
                fontWeight: 600,
                color: 'var(--primary)',
              }}
            >
              {vocabulary.pinyin}
            </span>
          </div>

          {/* Quick Audio button */}
          <div onClick={(e) => e.stopPropagation()}>
            <AudioPlayerButton textToSpeak={vocabulary.hanzi} variant="icon-only" size="sm" />
          </div>
        </div>

        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--foreground)', fontWeight: 500, marginTop: '2px' }}>
          {vocabulary.primaryMeaning}
        </div>
      </div>

      {/* Example Preview */}
      {firstExample && (
        <div
          style={{
            padding: 'var(--space-2) var(--space-3)',
            borderRadius: 'var(--radius-lg)',
            backgroundColor: 'var(--background)',
            border: '1px solid var(--border)',
            fontSize: '11px',
          }}
        >
          <span style={{ fontFamily: 'var(--font-hanzi)', fontWeight: 600, color: 'var(--foreground)' }}>
            {firstExample.hanzi}
          </span>
          <span style={{ color: 'var(--muted)', marginLeft: '6px' }}>
            &quot;{firstExample.meaning}&quot;
          </span>
        </div>
      )}

      {/* Bottom Footer: Lesson Source */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', fontSize: '10px', color: 'var(--muted)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <BookOpen size={12} />
          <span>Nguồn: {vocabulary.lessonSource}</span>
        </div>
        {vocabulary.lessons && vocabulary.lessons.length > 1 && (
          <span
            style={{
              padding: '1px 6px',
              borderRadius: 'var(--radius-full)',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              fontWeight: 700,
              fontSize: '9px',
            }}
          >
            {vocabulary.lessons.length} bài
          </span>
        )}
      </div>
    </div>
  );
};
