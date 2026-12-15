import './content-studio-editor.css';
import React, { useState, useEffect } from 'react';
import {
  X,
  Edit3,
  Save,
  Eye,
  BookOpen,
  HelpCircle,
  ExternalLink,
  Layers,
  Sparkles,
} from 'lucide-react';
import { ContentStatusBadge } from './ContentStatusBadge';
import { AdminExerciseEnginePreviewHost } from './AdminExerciseEnginePreviewHost';
import type {
  AdminExerciseItem,
  QuestionReviewStatus,
  UpdateAdminExerciseDTO,
} from '../types/admin-content.types';
import type {
  SkillCategory,
  MatchingPair,
  ClozeBlank,
} from '../../../../features/exercise-engine/types';
import type { ContentStatus } from '../types/common-content.types';
import { AudioAssetField } from './editor/AudioAssetField';
import { ClozeBlankFields } from './editor/ClozeBlankFields';
import { normalizeClozeBlanks, validateClozePassage } from '../../../../features/exercise-engine/utils/cloze-passage';

export interface AdminExerciseDetailDrawerProps {
  isOpen: boolean;
  exercise: AdminExerciseItem | null;
  onClose: () => void;
  onSave: (id: string, dto: UpdateAdminExerciseDTO) => void;
  onDelete?: (id: string) => void;
  onReviewAction?: (
    id: string,
    decision: QuestionReviewStatus,
    notes?: string,
    publishImmediately?: boolean
  ) => Promise<void> | void;
  onReportQuestion?: (id: string, reason: string) => Promise<void> | void;
  onNavigateToGrammar?: (grammarId: string) => void;
  onNavigateToLesson?: (lessonId: string) => void;
}

const SKILLS: Array<{ id: SkillCategory; label: string }> = [
  { id: 'vocabulary', label: 'Từ vựng (Vocabulary)' },
  { id: 'grammar', label: 'Ngữ pháp (Grammar)' },
  { id: 'listening', label: 'Nghe (Listening)' },
  { id: 'reading', label: 'Đọc hiểu (Reading)' },
  { id: 'sentence', label: 'Cấu trúc câu (Sentence)' },
  { id: 'comprehensive', label: 'Luyện tổng hợp (Comprehensive)' },
];

export const AdminExerciseDetailDrawer: React.FC<AdminExerciseDetailDrawerProps> = ({
  isOpen,
  exercise,
  onClose,
  onSave,
  onDelete,
  onReviewAction,
  onReportQuestion,
  onNavigateToGrammar,
  onNavigateToLesson,
}) => {
  const [activeTab, setActiveTab] = useState<'PREVIEW' | 'EDITOR' | 'METADATA'>('PREVIEW');
  const [isEditing, setIsEditing] = useState(false);
  const [reviewNoteInput, setReviewNoteInput] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [instruction, setInstruction] = useState('');
  const [hskLevel, setHskLevel] = useState<number>(2);
  const [skill, setSkill] = useState<SkillCategory>('grammar');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [status, setStatus] = useState<ContentStatus>('DRAFT');
  const [promptHanzi, setPromptHanzi] = useState('');
  const [promptPinyin, setPromptPinyin] = useState('');
  const [promptVietnamese, setPromptVietnamese] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correctOptionIndex, setCorrectOptionIndex] = useState<number>(0);
  const [sentenceTokens, setSentenceTokens] = useState<string[]>([]);
  const [correctSentence, setCorrectSentence] = useState('');
  const [matchingPairs, setMatchingPairs] = useState<MatchingPair[]>([]);
  const [audioUrl, setAudioUrl] = useState('');
  const [readingPassage, setReadingPassage] = useState('');
  const [clozeBlanks, setClozeBlanks] = useState<ClozeBlank[]>([]);
  const [explanation, setExplanation] = useState('');
  const [xpReward, setXpReward] = useState<number>(3);
  const [grammarPointId, setGrammarPointId] = useState<string | undefined>(undefined);
  const [lessonId, setLessonId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (exercise) {
      setTitle(exercise.title);
      setInstruction(exercise.instruction);
      setHskLevel(exercise.hskLevel);
      setSkill(exercise.skill);
      setDifficulty(exercise.difficulty);
      setStatus(exercise.status === 'PUBLISHED' ? 'DRAFT' : exercise.status);
      setPromptHanzi(exercise.promptHanzi || '');
      setPromptPinyin(exercise.promptPinyin || '');
      setPromptVietnamese(exercise.promptVietnamese || '');
      setOptions(exercise.options && exercise.options.length > 0 ? [...exercise.options] : ['', '', '', '']);
      setCorrectOptionIndex(exercise.correctOptionIndex ?? 0);
      setSentenceTokens(exercise.sentenceTokens ? [...exercise.sentenceTokens] : []);
      setCorrectSentence(exercise.correctSentence || '');
      setMatchingPairs(exercise.matchingPairs ? exercise.matchingPairs.map((m) => ({ ...m })) : []);
      setAudioUrl(exercise.audioUrl || '');
      setReadingPassage(exercise.readingPassage || '');
      setClozeBlanks(exercise.clozeBlanks ? exercise.clozeBlanks.map((blank) => ({ ...blank })) : []);
      setExplanation(exercise.explanation);
      setXpReward(exercise.xpReward);
      setGrammarPointId(exercise.grammarPointId);
      setLessonId(exercise.lessonId);
      setIsEditing(false);
      setEditorError(null);
    }
  }, [exercise]);

  if (!isOpen || !exercise) return null;

  const handleSave = () => {
    if (['listen-fill-blank', 'listen-order', 'reading-cloze'].includes(exercise.type) && (hskLevel < 1 || hskLevel > 4)) return;
    if (['listen-fill-blank', 'reading-cloze'].includes(exercise.type)) {
      const error = validateClozePassage(exercise.type === 'reading-cloze' ? readingPassage : promptHanzi, clozeBlanks);
      if (error) { setEditorError(error); setActiveTab('EDITOR'); return; }
    }
    if (['listen-fill-blank', 'listen-order'].includes(exercise.type) && !audioUrl.trim()) {
      setEditorError('Dạng nghe cần có audio.'); setActiveTab('EDITOR'); return;
    }
    if (exercise.type === 'listen-order' && (sentenceTokens.filter((token) => token.trim()).length < 2 || !correctSentence.trim())) {
      setEditorError('Dạng nghe sắp xếp cần ít nhất 2 mảnh từ và câu chuẩn.'); setActiveTab('EDITOR'); return;
    }
    setEditorError(null);
    onSave(exercise.id, {
      title,
      instruction,
      tags: exercise.tags,
      sourceId: exercise.sourceId,
      sourceLicense: exercise.sourceLicense,
      vocabularyId: exercise.vocabularyId,
      hskLevel,
      skill,
      difficulty,
      status,
      promptHanzi: promptHanzi.trim() || undefined,
      promptPinyin: promptPinyin.trim() || undefined,
      promptVietnamese: promptVietnamese.trim() || undefined,
      options: ['matching', 'listen-fill-blank', 'listen-order', 'reading-cloze', 'sentence-order'].includes(exercise.type) ? undefined : options.filter((o) => o.trim().length > 0),
      correctOptionIndex: ['matching', 'listen-fill-blank', 'listen-order', 'reading-cloze', 'sentence-order'].includes(exercise.type) ? undefined : correctOptionIndex,
      sentenceTokens: ['sentence-order', 'listen-order'].includes(exercise.type) ? sentenceTokens.filter((t) => t.trim().length > 0) : undefined,
      correctSentence: ['sentence-order', 'listen-order'].includes(exercise.type) ? correctSentence.trim() || undefined : undefined,
      matchingPairs: exercise.type === 'matching' && matchingPairs.length > 0 ? matchingPairs : undefined,
      audioUrl: audioUrl.trim() || undefined,
      readingPassage: exercise.type === 'reading-cloze' ? readingPassage.trim() : undefined,
      clozeBlanks: ['listen-fill-blank', 'reading-cloze'].includes(exercise.type) ? normalizeClozeBlanks(clozeBlanks) : undefined,
      explanation,
      xpReward,
      grammarPointId: grammarPointId?.trim() || undefined,
      lessonId: lessonId?.trim() || undefined,
    });
    setIsEditing(false);
  };

  return (
    <div className="cs-drawer-backdrop"
      onClick={onClose}
    >
      <div className="cs-drawer-panel" role="dialog" aria-modal="true" aria-label="Chi tiết câu hỏi"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="cs-editor-head">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: 'var(--text-xs)',
                  fontWeight: 700,
                  color: 'var(--primary)',
                  backgroundColor: '#FFF0F1',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-sm)',
                  fontFamily: 'monospace',
                }}
              >
                {exercise.id}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  backgroundColor: '#EFF6FF',
                  color: '#1D4ED8',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                HSK {exercise.hskLevel}
              </span>
              <span
                style={{
                  fontSize: '11px',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  padding: '2px 8px',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-main)',
                }}
              >
                {exercise.type}
              </span>
              <ContentStatusBadge status={exercise.status} />
            </div>
            <h2
              style={{
                fontSize: 'var(--text-base)',
                fontWeight: 700,
                color: 'var(--text-main)',
                margin: '6px 0 0 0',
              }}
            >
              {exercise.title}
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexShrink: 0 }}>
            {!isEditing ? (
              <button
                type="button"
                className="ds-btn ds-btn-secondary"
                onClick={() => {
                  setIsEditing(true);
                  setActiveTab('EDITOR');
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', height: '34px' }}
              >
                <Edit3 size={14} />
                <span>Biên tập</span>
              </button>
            ) : (
              <button
                type="button"
                className="ds-btn ds-btn-primary"
                onClick={handleSave}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', height: '34px' }}
              >
                <Save size={14} />
                <span>Lưu câu hỏi</span>
              </button>
            )}

            <button
              type="button"
              className="ds-btn ds-btn-ghost"
              onClick={onClose}
              aria-label="Đóng drawer"
              style={{ padding: '6px' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <nav className="cs-drawer-tabs" aria-label="Nội dung hồ sơ">
          <button
            type="button"
            onClick={() => setActiveTab('PREVIEW')}
            className={`cs-drawer-tab ${activeTab === 'PREVIEW' ? 'is-active' : ''}`}
          >
            <Eye size={14} />
            <span>Xem trước học viên (Exercise Engine)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('EDITOR')}
            className={`cs-drawer-tab ${activeTab === 'EDITOR' ? 'is-active' : ''}`}
          >
            <Edit3 size={14} />
            <span>Biên tập nội dung</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('METADATA')}
            className={`cs-drawer-tab ${activeTab === 'METADATA' ? 'is-active' : ''}`}
          >
            <Layers size={14} />
            <span>Liên kết & Siêu dữ liệu</span>
          </button>
        </nav>

        {/* Drawer Body */}
        <div className="cs-drawer-body">
          {activeTab === 'PREVIEW' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div
                style={{
                  padding: '8px 12px',
                  backgroundColor: '#F0FDF4',
                  border: '1px solid #BBF7D0',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '11px',
                  color: '#15803D',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Sparkles size={14} />
                <span>
                  Thành phần bên dưới được render bởi chính <strong>ExerciseRenderer</strong> của hệ thống học viên:
                </span>
              </div>

              {/* Reusable Exercise Engine Preview Host */}
              <AdminExerciseEnginePreviewHost exercise={exercise} />

              {/* Explanation card + Quality badge */}
              <div className="cs-answer-panel"
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-main)' }}>
                    Lời giải thích chuẩn cho học viên:
                  </span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        backgroundColor: exercise.hasSubstantiveExplanation ? '#DCFCE7' : '#FEF3C7',
                        color: exercise.hasSubstantiveExplanation ? '#166534' : '#92400E',
                      }}
                    >
                      {exercise.hasSubstantiveExplanation ? 'Giải thích đạt chuẩn' : 'Cần bổ sung giải thích'}
                    </span>
                    {exercise.isReported && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          backgroundColor: '#FEE2E2',
                          color: '#B91C1C',
                        }}
                      >
                        Đã bị báo lỗi
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-main)', lineHeight: 1.6 }}>
                  {exercise.explanation || '(Chưa có giải thích)'}
                </div>
                {(exercise.sourceId || exercise.sourceLicense) && (
                  <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--border)', fontSize: '11px', color: 'var(--muted)' }}>
                    Nguồn: <strong>{exercise.sourceId || 'Nội bộ'}</strong> · Giấy phép:{' '}
                    <strong>{exercise.sourceLicense || 'INTERNAL_AUTHORED'}</strong>
                    {exercise.qualityScore != null && ` · Điểm chất lượng: ${exercise.qualityScore}/100`}
                  </div>
                )}
              </div>

              {/* Phase 2 Review & Fault Reporting Controls */}
              {(onReviewAction || onReportQuestion) && (
                <div
                  style={{
                    padding: 'var(--space-3)',
                    backgroundColor: '#F8FAFC',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', fontWeight: 700 }}>
                    <span>Kiểm duyệt học thuật ({exercise.reviewStatus || 'DRAFT'})</span>
                    {exercise.reviewNotes && (
                      <span style={{ fontWeight: 500, color: 'var(--muted)' }}>
                        Ghi chú hiện tại: {exercise.reviewNotes}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '6px',
                      fontSize: '11px',
                      padding: '6px 8px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <span>
                      Phê duyệt quản trị:{' '}
                      <strong style={{ color: exercise.administrativeApprovalStatus === 'APPROVED' ? '#0369A1' : '#64748B' }}>
                        {exercise.administrativeApprovalStatus || 'NONE'}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>
                      Kiểm duyệt giảng viên:{' '}
                      <strong style={{ color: exercise.humanAcademicReviewStatus === 'APPROVED_BASELINE' ? '#15803D' : '#B45309' }}>
                        {exercise.humanAcademicReviewStatus || 'NOT_REVIEWED'}
                      </strong>
                    </span>
                    {exercise.administrativeApprovalScope && (
                      <span style={{ color: 'var(--muted)' }}>({exercise.administrativeApprovalScope})</span>
                    )}
                  </div>
                  <input
                    type="text"
                    className="ds-input"
                    value={reviewNoteInput}
                    onChange={(e) => {
                      setReviewNoteInput(e.target.value);
                      if (reviewError) setReviewError(null);
                    }}
                    placeholder="Ghi chú kiểm duyệt hoặc lý do từ chối / báo lỗi..."
                    style={{ width: '100%', height: '34px', fontSize: 'var(--text-xs)' }}
                  />
                  {reviewError && (
                    <div style={{ fontSize: '11px', color: '#DC2626', fontWeight: 600 }}>{reviewError}</div>
                  )}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {onReviewAction && (
                      <>
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary"
                          style={{ height: '30px', fontSize: '11px', padding: '0 10px' }}
                          onClick={() => void onReviewAction(exercise.id, 'APPROVED', reviewNoteInput.trim() || undefined, false)}
                        >
                          Duyệt (APPROVED)
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary"
                          style={{ height: '30px', fontSize: '11px', padding: '0 10px' }}
                          onClick={() => void onReviewAction(exercise.id, 'NEEDS_ACADEMIC_REVIEW', reviewNoteInput.trim() || 'Chuyển giảng viên rà soát chuyên môn')}
                        >
                          Cần chuyên môn duyệt
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-secondary"
                          style={{ height: '30px', fontSize: '11px', padding: '0 10px', color: '#B91C1C', borderColor: '#FCA5A5' }}
                          onClick={() => {
                            if (!reviewNoteInput.trim()) {
                              setReviewError('Vui lòng nhập lý do trước khi từ chối (REJECTED).');
                              return;
                            }
                            void onReviewAction(exercise.id, 'REJECTED', reviewNoteInput.trim());
                          }}
                        >
                          Từ chối (REJECTED)
                        </button>
                      </>
                    )}
                    {onReportQuestion && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost"
                        style={{ height: '30px', fontSize: '11px', padding: '0 10px', color: '#B45309' }}
                        onClick={() => {
                          const reason = reviewNoteInput.trim() || 'Báo lỗi từ CMS kiểm định';
                          void onReportQuestion(exercise.id, reason);
                        }}
                      >
                        Báo lỗi câu hỏi
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'EDITOR' && (
            <>
            {editorError && <p role="alert" style={{ color: '#B91C1C' }}>{editorError}</p>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <div className="cs-form-grid">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Tiêu đề câu hỏi
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    style={{ width: '100%', height: '36px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Yêu cầu / Hướng dẫn làm bài
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    style={{ width: '100%', height: '36px' }}
                  />
                </div>
              </div>

              <div className="cs-form-grid cs-form-grid--3">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Cấp độ HSK (1 - 6)
                  </label>
                  <select
                    className="ds-input"
                    value={hskLevel}
                    onChange={(e) => setHskLevel(Number(e.target.value))}
                    style={{ width: '100%', height: '36px' }}
                  >
                    {(['listen-fill-blank', 'listen-order', 'reading-cloze'].includes(exercise.type) ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6]).map((l) => (
                      <option key={l} value={l}>
                        HSK {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Kỹ năng kiểm tra
                  </label>
                  <select
                    className="ds-input"
                    value={skill}
                    onChange={(e) => setSkill(e.target.value as SkillCategory)}
                    style={{ width: '100%', height: '36px' }}
                  >
                    {SKILLS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Độ khó
                  </label>
                  <select
                    className="ds-input"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                    style={{ width: '100%', height: '36px' }}
                  >
                    <option value="easy">Dễ (Easy)</option>
                    <option value="medium">Trung bình (Medium)</option>
                    <option value="hard">Khó (Hard)</option>
                  </select>
                </div>
              </div>

              <div className="cs-form-grid">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Trạng thái xuất bản
                  </label>
                  <select
                    className="ds-input"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ContentStatus)}
                    style={{ width: '100%', height: '36px' }}
                  >
                    <option value="PENDING_REVIEW">Chờ duyệt (PENDING_REVIEW)</option>
                    <option value="DRAFT">Bản nháp (DRAFT)</option>
                    <option value="ARCHIVED">Lưu trữ (ARCHIVED)</option>
                  </select>
                  <small>Lưu thay đổi sẽ yêu cầu duyệt lại trước khi xuất bản.</small>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Phần thưởng XP
                  </label>
                  <input
                    type="number"
                    className="ds-input"
                    value={xpReward}
                    onChange={(e) => setXpReward(Number(e.target.value))}
                    style={{ width: '100%', height: '36px' }}
                  />
                </div>
              </div>

              <div className="cs-drawer-section-title">Nội dung đề bài</div>
              {/* Prompt Fields */}
              <div className="cs-form-grid">
                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Đề bài chữ Hán (Prompt Hanzi)
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    value={promptHanzi}
                    onChange={(e) => setPromptHanzi(e.target.value)}
                    placeholder="e.g. 请给我一 ___ 咖啡。"
                    style={{ width: '100%', height: '36px' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Phiên âm Pinyin
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    value={promptPinyin}
                    onChange={(e) => setPromptPinyin(e.target.value)}
                    placeholder="e.g. Qǐng gěi wǒ yī ___ kāfēi."
                    style={{ width: '100%', height: '36px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Bản dịch đề bài tiếng Việt
                </label>
                <input
                  type="text"
                  className="ds-input"
                  value={promptVietnamese}
                  onChange={(e) => setPromptVietnamese(e.target.value)}
                  placeholder="e.g. Xin cho tôi một cốc cà phê."
                  style={{ width: '100%', height: '36px' }}
                />
              </div>

              <div className="cs-drawer-section-title">Đáp án và phương án</div>
              {/* Multiple Choice Options */}
              {(exercise.type === 'multiple-choice' ||
                exercise.type === 'fill-blank' ||
                exercise.type === 'listen-choice' ||
                exercise.type === 'chinese-to-vietnamese' ||
                exercise.type === 'vietnamese-to-chinese') && (
                <div
                  style={{
                    padding: 'var(--space-3)',
                    backgroundColor: 'var(--background)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Danh sách các phương án trả lời & Chọn đáp án đúng:
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {options.map((opt, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="radio"
                          name="correctOptionRadio"
                          checked={correctOptionIndex === idx}
                          onChange={() => setCorrectOptionIndex(idx)}
                          style={{ accentColor: 'var(--primary)', cursor: 'pointer' }}
                        />
                        <span style={{ fontSize: '11px', fontWeight: 700, width: '20px' }}>
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <input
                          type="text"
                          className="ds-input"
                          value={opt}
                          onChange={(e) => {
                            const next = [...options];
                            next[idx] = e.target.value;
                            setOptions(next);
                          }}
                          placeholder={`Lựa chọn ${String.fromCharCode(65 + idx)}`}
                          style={{ flex: 1, height: '32px', fontSize: 'var(--text-xs)' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Sentence Order Tokens */}
              {(exercise.type === 'sentence-order' || exercise.type === 'listen-order') && (
                <div
                  style={{
                    padding: 'var(--space-3)',
                    backgroundColor: 'var(--background)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                    Các mảnh từ rời (Tokens) - Cách nhau bằng dấu phẩy:
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    value={sentenceTokens.join(', ')}
                    onChange={(e) => {
                      const tokens = e.target.value.split(',').map((t) => t.trim());
                      setSentenceTokens(tokens);
                    }}
                    placeholder="e.g. 喝, 我, 茶, 想"
                    style={{ width: '100%', height: '36px', marginBottom: '8px' }}
                  />
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Câu hoàn chỉnh chuẩn:
                  </label>
                  <input
                    type="text"
                    className="ds-input"
                    value={correctSentence}
                    onChange={(e) => setCorrectSentence(e.target.value)}
                    placeholder="e.g. 我想喝茶"
                    style={{ width: '100%', height: '36px' }}
                  />
                </div>
              )}

              {['listen-fill-blank', 'listen-order'].includes(exercise.type) && (
                <div style={{ marginBottom: 'var(--space-3)' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: 6 }}>Audio URL</label>
                  <AudioAssetField value={audioUrl} hskLevel={hskLevel} kind="listening" onChange={setAudioUrl} />
                </div>
              )}

              {exercise.type === 'listen-fill-blank' && (
                <div style={{ marginBottom: 'var(--space-3)' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: 6 }}>Câu có chỗ trống (dùng ___)</label>
                  <input type="text" className="ds-input" value={promptHanzi} onChange={(e) => setPromptHanzi(e.target.value)} placeholder="我___去学校。" style={{ width: '100%', height: 36, marginBottom: 8 }} />
                  <ClozeBlankFields blanks={clozeBlanks} onChange={setClozeBlanks} inputClassName="ds-input" />
                </div>
              )}

              {exercise.type === 'reading-cloze' && (
                <div style={{ marginBottom: 'var(--space-3)' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: 6 }}>Đoạn đọc (đánh dấu chỗ trống bằng ___)</label>
                  <textarea className="ds-input" rows={4} value={readingPassage} onChange={(e) => setReadingPassage(e.target.value)} style={{ width: '100%', padding: 8 }} />
                  <ClozeBlankFields blanks={clozeBlanks} onChange={setClozeBlanks} inputClassName="ds-input" />
                </div>
              )}

              {exercise.type === 'matching' && (
                <div style={{ marginBottom: 'var(--space-3)' }}>
                  <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: 6 }}>Các cặp nối Hán tự và nghĩa</label>
                  {matchingPairs.map((pair, index) => (
                    <div key={pair.id} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 6, marginTop: 6 }}>
                      <input className="ds-input" value={pair.hanzi} onChange={(e) => setMatchingPairs(matchingPairs.map((item, i) => i === index ? { ...item, hanzi: e.target.value } : item))} placeholder={`Hán tự ${index + 1}`} />
                      <input className="ds-input" value={pair.meaning} onChange={(e) => setMatchingPairs(matchingPairs.map((item, i) => i === index ? { ...item, meaning: e.target.value } : item))} placeholder={`Nghĩa ${index + 1}`} />
                      {matchingPairs.length > 2 && <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setMatchingPairs(matchingPairs.filter((_, i) => i !== index))}>Xóa</button>}
                    </div>
                  ))}
                  <button type="button" className="ds-btn ds-btn-outline ds-btn-sm" onClick={() => setMatchingPairs([...matchingPairs, { id: crypto.randomUUID(), hanzi: '', meaning: '' }])} style={{ marginTop: 8 }}>+ Thêm cặp</button>
                </div>
              )}

              <div>
                <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                  Lời giải thích chi tiết
                </label>
                <textarea
                  className="ds-input"
                  rows={3}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  style={{ width: '100%', padding: '8px' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-primary"
                  onClick={handleSave}
                  style={{ height: '34px', fontSize: 'var(--text-xs)' }}
                >
                  Lưu thay đổi biên tập
                </button>
              </div>
            </div>
            </>
          )}
          {activeTab === 'METADATA' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div
                style={{
                  padding: 'var(--space-4)',
                  backgroundColor: '#F8FAFC',
                  borderRadius: 'var(--radius-md)',
                  border: '1px dashed var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-3)',
                }}
              >
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-main)' }}>
                  Quan hệ & Điều hướng liên kết:
                </div>

                {/* Linked Grammar Point */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-xs)' }}>
                    <HelpCircle size={16} color="var(--primary)" />
                    <span>Điểm ngữ pháp kiểm tra:</span>
                    <strong>{exercise.grammarPointId || 'Chưa liên kết'}</strong>
                  </div>

                  {exercise.grammarPointId && onNavigateToGrammar && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      style={{ height: '30px', fontSize: 'var(--text-xs)', display: 'flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => onNavigateToGrammar(exercise.grammarPointId!)}
                    >
                      <span>Xem điểm ngữ pháp</span>
                      <ExternalLink size={12} />
                    </button>
                  )}
                </div>

                {/* Linked Lesson */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-xs)' }}>
                    <BookOpen size={16} color="#059669" />
                    <span>Bài học áp dụng:</span>
                    <strong>{exercise.lessonId || 'Kho chung (Toàn khóa)'}</strong>
                  </div>

                  {exercise.lessonId && onNavigateToLesson && (
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary"
                      style={{ height: '30px', fontSize: 'var(--text-xs)', display: 'flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => onNavigateToLesson(exercise.lessonId!)}
                    >
                      <span>Mở Lesson Editor</span>
                      <ExternalLink size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="cs-drawer-section-title">Thuộc tính kỹ thuật</div>
              {/* Technical properties */}
              <div
                style={{
                  padding: 'var(--space-3)',
                  backgroundColor: 'var(--background)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  fontSize: '11px',
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                }}
              >
                <div>
                  <span style={{ color: 'var(--muted)' }}>Thời gian tạo:</span>{' '}
                  <strong>{new Date(exercise.createdAt).toLocaleDateString('vi-VN')}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)' }}>Cập nhật lần cuối:</span>{' '}
                  <strong>{new Date(exercise.updatedAt).toLocaleDateString('vi-VN')}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)' }}>Phần thưởng hoàn thành:</span>{' '}
                  <strong>+{exercise.xpReward} XP</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--muted)' }}>Cấp độ lưu trữ:</span>{' '}
                  <strong>{exercise.hskLevelId}</strong>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div
          style={{
            padding: 'var(--space-3) var(--space-5)',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--background)',
          }}
        >
          {onDelete && (
            <button
              type="button"
              className="ds-btn"
              onClick={() => onDelete(exercise.id)}
              style={{
                color: '#EF4444',
                borderColor: '#FCA5A5',
                height: '34px',
                fontSize: 'var(--text-xs)',
              }}
            >
              Lưu trữ / Xóa
            </button>
          )}

          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={onClose}
            style={{ height: '34px', fontSize: 'var(--text-xs)', marginLeft: 'auto' }}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
