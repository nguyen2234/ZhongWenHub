import React, { useEffect, useState } from 'react';
import { Volume2, AlertCircle } from 'lucide-react';
import { authTokenService } from '../../../core/api/client/auth-token.service';

interface ExamAudioPlayerProps {
  attemptId?: string | null;
  questionId: string;
  audioUrl?: string | null;
}

function getApiBase(): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  return base.replace(/\/+$/, '');
}

export const ExamAudioPlayer: React.FC<ExamAudioPlayerProps> = ({ attemptId, questionId, audioUrl }) => {
  const trimmedUrl = audioUrl?.trim() ?? '';
  const isAbsoluteExternal = /^https?:\/\//i.test(trimmedUrl);
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(isAbsoluteExternal ? trimmedUrl : null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (!trimmedUrl) {
      setResolvedSrc(null);
      return;
    }
    if (isAbsoluteExternal || !attemptId) {
      setResolvedSrc(trimmedUrl);
      return;
    }

    let active = true;
    let objectUrl: string | null = null;
    const controller = new AbortController();
    const token = authTokenService.getAccessToken();
    const endpoint = `${getApiBase()}/exams/attempts/${encodeURIComponent(attemptId)}/questions/${encodeURIComponent(questionId)}/audio`;

    fetch(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Không tải được tệp âm thanh nghe của câu hỏi.');
        }
        const blob = await response.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setResolvedSrc(objectUrl);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted && active) {
          setResolvedSrc(null);
          setError(err instanceof Error && err.message ? err.message : 'Âm thanh nghe hiện không khả dụng.');
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [attemptId, questionId, trimmedUrl, isAbsoluteExternal]);

  if (!trimmedUrl) {
    return (
      <div className="mock-availability-note" role="status">
        <AlertCircle size={16} />
        <span>Chưa có tệp âm thanh nghe cho câu hỏi này.</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mock-availability-note" role="alert">
        <AlertCircle size={16} />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="mock-audio-player">
      <div className="mock-audio-label">
        <Volume2 size={16} aria-hidden="true" />
        <span>Nghe đoạn âm thanh câu hỏi</span>
      </div>
      {resolvedSrc ? (
        <audio
          controls
          preload="none"
          src={resolvedSrc}
          onError={() => setError('Không thể phát tệp âm thanh nghe của câu hỏi này.')}
        />
      ) : (
        <span className="mock-audio-loading">Đang tải âm thanh…</span>
      )}
    </div>
  );
};
