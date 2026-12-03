import React from 'react';
import { MessageCircle, MessagesSquare, Sparkles } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAITutor } from '../context/AITutorContext';
import { AITutorChatView } from '../components/chat/AITutorChatView';
import { AITutorConversationWorkspace } from '../components/AITutorConversationWorkspace';
import '../ai-tutor-workspace.css';

type WorkspaceMode = 'ask' | 'practice';

export const AITutorWorkspacePage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { activeContext } = useAITutor();
  const requestedMode = params.get('mode');
  const mode: WorkspaceMode = requestedMode === 'practice' || requestedMode === 'live' ? 'practice' : 'ask';

  const selectMode = (next: WorkspaceMode) => {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      updated.set('mode', next);
      return updated;
    }, { replace: true });
  };

  return (
    <main className="aitw-page" aria-labelledby="aitw-title">
      <header className="aitw-page-header">
        <div className="aitw-page-heading">
          <span className="aitw-page-mark" aria-hidden="true"><Sparkles size={19} /></span>
          <div>
            <p className="aitw-eyebrow">HỌC TIẾNG TRUNG CÙNG TRỢ GIẢNG AI</p>
            <h1 id="aitw-title">Trợ giảng AI</h1>
            <p className="aitw-page-description">Hỏi về bài học hoặc luyện nói theo tình huống thực tế.</p>
          </div>
        </div>
        <div className="aitw-mode-switch" role="tablist" aria-label="Chọn cách học với trợ giảng">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ask'}
            className={mode === 'ask' ? 'is-active' : ''}
            onClick={() => selectMode('ask')}
          >
            <MessageCircle size={16} aria-hidden="true" />
            Hỏi trợ giảng
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'practice'}
            className={mode === 'practice' ? 'is-active' : ''}
            onClick={() => selectMode('practice')}
          >
            <MessagesSquare size={16} aria-hidden="true" />
            Luyện hội thoại
          </button>
        </div>
      </header>

      <section className="aitw-workspace" aria-label={mode === 'ask' ? 'Hỏi trợ giảng' : 'Luyện hội thoại'}>
        {mode === 'ask' ? (
          <AITutorChatView initialContext={activeContext} />
        ) : (
          <AITutorConversationWorkspace />
        )}
      </section>
    </main>
  );
};

export default AITutorWorkspacePage;
