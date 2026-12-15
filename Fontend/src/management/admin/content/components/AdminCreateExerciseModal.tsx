import './content-studio-editor.css';
import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { CreateAdminExerciseDTO } from '../types/admin-content.types';
import type { ExerciseType, SkillCategory, MatchingPair, ClozeBlank } from '../../../../features/exercise-engine/types';
import { AudioAssetField } from './editor/AudioAssetField';

export interface AdminCreateExerciseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (dto: CreateAdminExerciseDTO) => void;
  prefilledGrammarId?: string;
  prefilledLessonId?: string;
  prefilledHskLevel?: number;
}

const SUPPORTED_TYPES: Array<{ type: ExerciseType; label: string }> = [
  { type: 'multiple-choice', label: 'Trắc nghiệm chọn 1 đáp án (Multiple Choice)' },
  { type: 'fill-blank', label: 'Điền từ vào chỗ trống (Fill Blank)' },
  { type: 'sentence-order', label: 'Sắp xếp trật tự câu (Sentence Order)' },
  { type: 'matching', label: 'Nối từ tương ứng (Matching)' },
  { type: 'chinese-to-vietnamese', label: 'Dịch Hán sang Việt (ZH → VI)' },
  { type: 'vietnamese-to-chinese', label: 'Dịch Việt sang Hán (VI → ZH)' },
  { type: 'listen-choice', label: 'Nghe và chọn đáp án (Listening Choice)' },
  { type: 'listen-fill-blank', label: 'Nghe và điền chỗ trống (HSK 1–4)' },
  { type: 'listen-order', label: 'Nghe và sắp xếp câu (HSK 1–4)' },
  { type: 'reading-cloze', label: 'Đọc và điền nhiều chỗ trống (HSK 1–4)' },
];

const SKILLS: Array<{ id: SkillCategory; label: string }> = [
  { id: 'vocabulary', label: 'Từ vựng (Vocabulary)' },
  { id: 'grammar', label: 'Ngữ pháp (Grammar)' },
  { id: 'listening', label: 'Nghe (Listening)' },
  { id: 'reading', label: 'Đọc hiểu (Reading)' },
  { id: 'sentence', label: 'Cấu trúc câu (Sentence)' },
  { id: 'comprehensive', label: 'Luyện tổng hợp (Comprehensive)' },
];

export const AdminCreateExerciseModal: React.FC<AdminCreateExerciseModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  prefilledGrammarId,
  prefilledLessonId,
  prefilledHskLevel = 2,
}) => {
  const [exerciseType, setExerciseType] = useState<ExerciseType>('multiple-choice');
  const [skill, setSkill] = useState<SkillCategory>('grammar');
  const [hskLevel, setHskLevel] = useState<number>(prefilledHskLevel);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [title, setTitle] = useState('');
  const [instruction, setInstruction] = useState('Chọn đáp án chính xác:');
  const [promptHanzi, setPromptHanzi] = useState('');
  const [promptPinyin, setPromptPinyin] = useState('');
  const [promptVietnamese, setPromptVietnamese] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correctOptionIndex, setCorrectOptionIndex] = useState<number>(0);
  const [sentenceTokensInput, setSentenceTokensInput] = useState('');
  const [correctSentence, setCorrectSentence] = useState('');
  const [matchingPairs, setMatchingPairs] = useState<MatchingPair[]>([
    { id: '1', hanzi: '', meaning: '' },
    { id: '2', hanzi: '', meaning: '' },
  ]);
  const [audioUrl, setAudioUrl] = useState('');
  const [readingPassage, setReadingPassage] = useState('');
  const [clozeBlanks, setClozeBlanks] = useState<ClozeBlank[]>([{ id: '1', answer: '', options: [] }]);
  const [explanation, setExplanation] = useState('');
  const [grammarPointId, setGrammarPointId] = useState(prefilledGrammarId || '');
  const [lessonId, setLessonId] = useState(prefilledLessonId || '');
  const [xpReward, setXpReward] = useState(3);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề câu hỏi.');
      return;
    }
    if (!instruction.trim()) {
      setErrorMsg('Vui lòng nhập hướng dẫn làm bài.');
      return;
    }
    if (['listen-fill-blank', 'listen-order', 'reading-cloze'].includes(exerciseType) && (hskLevel < 1 || hskLevel > 4)) {
      setErrorMsg('Các dạng bài mới chỉ hỗ trợ HSK 1–4.');
      return;
    }
    if (!explanation.trim()) {
      setErrorMsg('Vui lòng nhập lời giải thích chuẩn.');
      return;
    }
    if (!promptHanzi.trim() && !promptVietnamese.trim() && !readingPassage.trim() && !['listen-fill-blank', 'listen-order'].includes(exerciseType)) {
      setErrorMsg('Vui lòng nhập ít nhất Đề bài Chữ Hán hoặc Bản dịch tiếng Việt.');
      return;
    }

    if (
      exerciseType === 'multiple-choice' ||
      exerciseType === 'fill-blank' ||
      exerciseType === 'listen-choice' ||
      exerciseType === 'chinese-to-vietnamese' ||
      exerciseType === 'vietnamese-to-chinese'
    ) {
      const validOptions = options.map((o) => o.trim()).filter((o) => o.length > 0);
      if (validOptions.length < 2) {
        setErrorMsg('Dạng bài này cần tối thiểu 2 phương án trả lời.');
        return;
      }
      if (correctOptionIndex < 0 || correctOptionIndex >= validOptions.length) {
        setErrorMsg('Vui lòng chọn đáp án đúng hợp lệ.');
        return;
      }
    }

    if (exerciseType === 'sentence-order') {
      const tokens = sentenceTokensInput
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
      if (tokens.length < 2) {
        setErrorMsg('Dạng sắp xếp câu cần tối thiểu 2 mảnh từ rời.');
        return;
      }
      if (!correctSentence.trim()) {
        setErrorMsg('Vui lòng nhập câu hoàn chỉnh chuẩn.');
        return;
      }
    }

    if (exerciseType === 'matching') {
      const validPairs = matchingPairs.filter((p) => p.hanzi.trim() && p.meaning.trim());
      if (validPairs.length < 2) {
        setErrorMsg('Dạng bài nối từ cần tối thiểu 2 cặp Hán - Nghĩa tương ứng.');
        return;
      }
    }

    if (exerciseType === 'listen-fill-blank' && (!audioUrl.trim() || !correctSentence.trim())) {
      setErrorMsg('Dạng nghe điền chỗ trống cần audio và đáp án đúng.');
      return;
    }
    if (exerciseType === 'listen-order' && (!audioUrl.trim() || sentenceTokensInput.split(',').filter((t) => t.trim()).length < 2 || !correctSentence.trim())) {
      setErrorMsg('Dạng nghe sắp xếp cần audio, ít nhất 2 mảnh từ và câu chuẩn.');
      return;
    }
    if (exerciseType === 'reading-cloze' && (!readingPassage.trim() || !clozeBlanks.some((blank) => (blank.answer ?? '').trim()))) {
      setErrorMsg('Dạng đọc điền nhiều chỗ trống cần đoạn văn và ít nhất một đáp án.');
      return;
    }

    // Default status: strictly DRAFT per requirement
    onSubmit({
      type: exerciseType,
      skill,
      hskLevel,
      difficulty,
      status: 'DRAFT',
      title: title.trim(),
      instruction: instruction.trim(),
      promptHanzi: promptHanzi.trim() || undefined,
      promptPinyin: promptPinyin.trim() || undefined,
      promptVietnamese: promptVietnamese.trim() || undefined,
      audioUrl: audioUrl.trim() || undefined,
      options: options.map((o) => o.trim()).filter((o) => o.length > 0),
      correctOptionIndex,
      sentenceTokens: sentenceTokensInput
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
      correctSentence: correctSentence.trim() || undefined,
      matchingPairs: matchingPairs.filter((p) => p.hanzi.trim() && p.meaning.trim()),
      readingPassage: readingPassage.trim() || undefined,
      clozeBlanks: clozeBlanks.filter((blank) => (blank.answer ?? '').trim()).map((blank) => ({
        ...blank,
        answer: (blank.answer ?? '').trim(),
        options: blank.options?.map((option) => option.trim()).filter(Boolean),
      })),
      explanation: explanation.trim(),
      grammarPointId: grammarPointId.trim() || undefined,
      lessonId: lessonId.trim() || undefined,
      xpReward,
    });

    onClose();
  };

  return (
    <div className="cs-modal-backdrop"
      onClick={onClose}
    >
      <div className="cs-modal-panel" role="dialog" aria-modal="true" aria-label="Tạo câu hỏi"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cs-editor-head">
          <div>
            <h3 style={{ fontSize: 'var(--text-base)', fontWeight: 700, margin: 0 }}>
              Tạo mới Câu hỏi Bài tập
            </h3>
            <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
              Nội dung tạo mới sẽ ở trạng thái Bản nháp (DRAFT) để đảm bảo chất lượng
            </span>
          </div>
          <button type="button" className="ds-btn ds-btn-ghost" onClick={onClose} style={{ padding: '6px' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="cs-editor-form">
          <div className="cs-form-intro"><strong>Biên soạn câu hỏi</strong><span>Chọn dạng câu hỏi, nhập đề và đáp án để lưu bản nháp.</span></div>
          {errorMsg && (
            <div role="alert" className="cs-validation-error"
              style={{
                padding: '8px 12px',
                backgroundColor: '#FEE2E2',
                border: '1px solid #FCA5A5',
                borderRadius: 'var(--radius-sm)',
                color: '#991B1B',
                fontSize: 'var(--text-xs)',
              }}
            >
              {errorMsg}
            </div>
          )}

          <section className="cs-form-group"><h4>Phân loại câu hỏi</h4>
          <div className="cs-form-grid">
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Dạng bài tập (Exercise Engine Type) *
              </label>
              <select
                className="ds-input"
                value={exerciseType}
                onChange={(e) => {
                  const nextType = e.target.value as ExerciseType;
                  setExerciseType(nextType);
                  if (['listen-fill-blank', 'listen-order', 'reading-cloze'].includes(nextType) && hskLevel > 4) setHskLevel(4);
                }}
                style={{ width: '100%', height: '36px' }}
              >
                {SUPPORTED_TYPES.map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Kỹ năng trọng tâm *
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
          </div>

          <div className="cs-form-grid cs-form-grid--3">
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Cấp độ HSK *
              </label>
              <select
                className="ds-input"
                value={hskLevel}
                onChange={(e) => setHskLevel(Number(e.target.value))}
                style={{ width: '100%', height: '36px' }}
              >
                {(['listen-fill-blank', 'listen-order', 'reading-cloze'].includes(exerciseType) ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6]).map((l) => (
                  <option key={l} value={l}>
                    HSK {l}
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
                <option value="easy">Dễ</option>
                <option value="medium">Trung bình</option>
                <option value="hard">Khó</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Điểm XP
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

          </section>
          <section className="cs-form-group"><h4>Nội dung đề bài</h4>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Tiêu đề câu hỏi *
            </label>
            <input
              type="text"
              className="ds-input"
              placeholder="e.g. Điền lượng từ phù hợp cho đồ uống"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ width: '100%', height: '36px' }}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Yêu cầu đề bài *
            </label>
            <input
              type="text"
              className="ds-input"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              style={{ width: '100%', height: '36px' }}
              required
            />
          </div>

          <div className="cs-form-grid">
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Đề bài Chữ Hán (tùy chọn)
              </label>
              <input
                type="text"
                className="ds-input"
                placeholder="e.g. 请给我一 ___ 咖啡。"
                value={promptHanzi}
                onChange={(e) => setPromptHanzi(e.target.value)}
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
                placeholder="e.g. Qǐng gěi wǒ yī ___ kāfēi."
                value={promptPinyin}
                onChange={(e) => setPromptPinyin(e.target.value)}
                style={{ width: '100%', height: '36px' }}
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Bản dịch tiếng Việt (tùy chọn)
            </label>
            <input
              type="text"
              className="ds-input"
              placeholder="e.g. Xin cho tôi một cốc cà phê."
              value={promptVietnamese}
              onChange={(e) => setPromptVietnamese(e.target.value)}
              style={{ width: '100%', height: '36px' }}
            />
          </div>

          {['listen-fill-blank', 'listen-order'].includes(exerciseType) && (
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>URL audio *</label>
              <AudioAssetField value={audioUrl} hskLevel={hskLevel} kind="listening" onChange={setAudioUrl} />
            </div>
          )}

          </section>
          <section className="cs-form-group"><h4>Đáp án theo dạng câu hỏi</h4>
          {/* Type specific: Options for Multiple choice / Fill blank */}
          {(exerciseType === 'multiple-choice' ||
            exerciseType === 'fill-blank' ||
            exerciseType === 'listen-choice' ||
            exerciseType === 'chinese-to-vietnamese' ||
            exerciseType === 'vietnamese-to-chinese') && (
            <div style={{ padding: 'var(--space-3)', backgroundColor: 'var(--background)', borderRadius: 'var(--radius-md)' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Nhập phương án và tích chọn phương án ĐÚNG:
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {options.map((opt, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="radio"
                      name="newCorrectOptionRadio"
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
                      style={{ flex: 1, height: '30px', fontSize: 'var(--text-xs)' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Type specific: Sentence order */}
          {(exerciseType === 'sentence-order' || exerciseType === 'listen-order') && (
            <div style={{ padding: 'var(--space-3)', backgroundColor: 'var(--background)', borderRadius: 'var(--radius-md)' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                Các mảnh từ (ngăn cách bằng dấu phẩy) *
              </label>
              <input
                type="text"
                className="ds-input"
                placeholder="e.g. 喝, 我, 茶, 想"
                value={sentenceTokensInput}
                onChange={(e) => setSentenceTokensInput(e.target.value)}
                style={{ width: '100%', height: '34px', marginBottom: '6px' }}
              />
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                Câu ghép hoàn chỉnh chuẩn *
              </label>
              <input
                type="text"
                className="ds-input"
                placeholder="e.g. 我想喝茶"
                value={correctSentence}
                onChange={(e) => setCorrectSentence(e.target.value)}
                style={{ width: '100%', height: '34px' }}
              />
            </div>
          )}

          {/* Type specific: Matching pairs */}
          {exerciseType === 'listen-fill-blank' && (
            <div style={{ padding: 'var(--space-3)', backgroundColor: 'var(--background)', borderRadius: 'var(--radius-md)' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Câu có chỗ trống (dùng ___) *</label>
              <input type="text" className="ds-input" value={promptHanzi} onChange={(e) => setPromptHanzi(e.target.value)} placeholder="我___去学校。" style={{ width: '100%', height: '34px', marginBottom: 8 }} />
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Đáp án đúng *</label>
              <input type="text" className="ds-input" value={correctSentence} onChange={(e) => setCorrectSentence(e.target.value)} placeholder="明天" style={{ width: '100%', height: '34px' }} />
            </div>
          )}

          {exerciseType === 'reading-cloze' && (
            <div style={{ padding: 'var(--space-3)', backgroundColor: 'var(--background)', borderRadius: 'var(--radius-md)' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>Đoạn văn (đánh dấu vị trí trống bằng ___) *</label>
              <textarea className="ds-input" rows={4} value={readingPassage} onChange={(e) => setReadingPassage(e.target.value)} placeholder="小明每天早上___去学校。" style={{ width: '100%', padding: 8, marginBottom: 10 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 11 }}>Đáp án theo thứ tự chỗ trống *</strong>
                <button type="button" className="ds-btn ds-btn-ghost ds-btn-xs" onClick={() => setClozeBlanks([...clozeBlanks, { id: String(Date.now()), answer: '', options: [] }])}>Thêm chỗ trống</button>
              </div>
              {clozeBlanks.map((blank, index) => (
                <div key={blank.id} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: 6, marginBottom: 6 }}>
                  <input className="ds-input" value={blank.answer} onChange={(e) => setClozeBlanks(clozeBlanks.map((item, i) => i === index ? { ...item, answer: e.target.value } : item))} placeholder={`Đáp án ${index + 1}`} />
                  <input className="ds-input" value={blank.options?.join(', ') || ''} onChange={(e) => setClozeBlanks(clozeBlanks.map((item, i) => i === index ? { ...item, options: e.target.value.split(',').map((value) => value.trim()).filter(Boolean) } : item))} placeholder="Các lựa chọn (phân cách dấu phẩy, tùy chọn)" />
                  {clozeBlanks.length > 1 && <button type="button" className="ds-btn ds-btn-ghost ds-btn-xs" onClick={() => setClozeBlanks(clozeBlanks.filter((_, i) => i !== index))}>Xóa</button>}
                </div>
              ))}
            </div>
          )}

          {exerciseType === 'matching' && (
            <div style={{ padding: 'var(--space-3)', backgroundColor: 'var(--background)', borderRadius: 'var(--radius-md)' }}>
              <label style={{ fontSize: '11px', fontWeight: 700, display: 'block', marginBottom: '6px' }}>
                Các cặp từ nối tương ứng (Chữ Hán - Nghĩa tiếng Việt) *
              </label>
              {matchingPairs.map((pair, idx) => (
                <div key={pair.id} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '6px' }}>
                  <input
                    type="text"
                    className="ds-input"
                    placeholder={`Chữ Hán cặp ${idx + 1} (e.g. 咖啡)`}
                    value={pair.hanzi}
                    onChange={(e) => {
                      const next = [...matchingPairs];
                      next[idx] = { ...next[idx], hanzi: e.target.value };
                      setMatchingPairs(next);
                    }}
                    style={{ height: '32px', fontSize: 'var(--text-xs)' }}
                  />
                  <input
                    type="text"
                    className="ds-input"
                    placeholder={`Nghĩa tiếng Việt cặp ${idx + 1} (e.g. Cà phê)`}
                    value={pair.meaning}
                    onChange={(e) => {
                      const next = [...matchingPairs];
                      next[idx] = { ...next[idx], meaning: e.target.value };
                      setMatchingPairs(next);
                    }}
                    style={{ height: '32px', fontSize: 'var(--text-xs)' }}
                  />
                </div>
              ))}
            </div>
          )}

          </section>
          <section className="cs-form-group"><h4>Giải thích và liên kết</h4>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
              Lời giải thích đáp án *
            </label>
            <textarea
              className="ds-input"
              rows={3}
              placeholder="Giải thích vì sao chọn đáp án này, dẫn chứng ngữ pháp..."
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              style={{ width: '100%', padding: '8px' }}
              required
            />
          </div>

          <div className="cs-form-grid">
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Mã điểm ngữ pháp liên kết (tùy chọn)
              </label>
              <input
                type="text"
                className="ds-input"
                placeholder="e.g. g-hsk2-01"
                value={grammarPointId}
                onChange={(e) => setGrammarPointId(e.target.value)}
                style={{ width: '100%', height: '34px' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                Mã bài học liên kết (tùy chọn)
              </label>
              <input
                type="text"
                className="ds-input"
                placeholder="e.g. les-8"
                value={lessonId}
                onChange={(e) => setLessonId(e.target.value)}
                style={{ width: '100%', height: '34px' }}
              />
            </div>
          </div>

          </section>
          <div className="cs-form-footer"
            style={{
              paddingTop: 'var(--space-3)',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 'var(--space-2)',
            }}
          >
            <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose} style={{ height: '34px' }}>
              Hủy
            </button>
            <button type="submit" className="ds-btn ds-btn-primary" style={{ height: '34px' }}>
              Tạo câu hỏi (Bản nháp)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
