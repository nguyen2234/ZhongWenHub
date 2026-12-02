import React from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { RunnerTimer } from './RunnerTimer';
import { AutosaveIndicator } from './AutosaveIndicator';
import type { AutosaveStatus } from '../../hooks/useAssignmentAutosave';

interface RunnerHeaderProps {
  title: string; classNameText: string; answeredCount: number; totalQuestions: number; progressPercent: number;
  formattedTime: string; isWarning5Min: boolean; isWarning1Min: boolean; isExpired: boolean;
  autosaveStatus: AutosaveStatus; lastSavedAt: string | null; canRetrySubmit: boolean; onBack: () => void; onSubmitClick: () => void;
}

export const RunnerHeader: React.FC<RunnerHeaderProps> = ({
  title, classNameText, answeredCount, totalQuestions, progressPercent, formattedTime,
  isWarning5Min, isWarning1Min, isExpired, autosaveStatus, lastSavedAt, canRetrySubmit, onBack, onSubmitClick,
}) => <header className="hw-runner-header">
  <div className="hw-runner-header-inner">
    <div className="hw-runner-title-group">
      <button type="button" className="hw-runner-back" onClick={onBack} aria-label="Rời bài làm"><ArrowLeft size={18} /></button>
      <div><h1>{title}</h1>{classNameText && <span>{classNameText}</span>}</div>
    </div>
    <div className="hw-runner-progress">
      <div><span>Đã làm {answeredCount}/{totalQuestions} câu</span><strong>{progressPercent}%</strong></div>
      <div className="hw-runner-progress-track"><span style={{ width: `${progressPercent}%` }} /></div>
      <AutosaveIndicator status={autosaveStatus} lastSavedAt={lastSavedAt} />
    </div>
    <div className="hw-runner-actions"><RunnerTimer formattedTime={formattedTime} isWarning5Min={isWarning5Min} isWarning1Min={isWarning1Min} isExpired={isExpired} /><button type="button" className="hw-button hw-button-primary" onClick={onSubmitClick} disabled={isExpired && !canRetrySubmit}><span>{isExpired && canRetrySubmit ? 'Thử nộp lại' : 'Nộp bài'}</span><Send size={14} /></button></div>
  </div>
</header>;
