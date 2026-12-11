import React, { useRef, useState } from 'react';
import { LoaderCircle, MessageCircle, Plus, RotateCcw, Send, Sparkles } from 'lucide-react';
import { AITutorService } from '../../services/AITutorService';
import { AITutorMessageItem } from '../AITutorMessageItem';
import type { AITutorContext, AITutorMessage, AITutorMode } from '../../types';

const MODES: { id: AITutorMode; label: string }[] = [
  { id: 'ASK', label: 'Hỏi đáp' },
  { id: 'EXPLAIN', label: 'Giải thích' },
  { id: 'CORRECT', label: 'Sửa câu' },
  { id: 'PRACTICE', label: 'Luyện tập' },
];

const SUGGESTIONS: Record<AITutorMode, string[]> = {
  ASK: ['Khi nào dùng 想 và 要?', 'Giải thích cách dùng 了 trong câu này', 'Cho ví dụ với từ 我觉得'],
  EXPLAIN: ['Giải thích cấu trúc 因为…所以…', 'Phân biệt 再 và 又', 'Cách dùng lượng từ 本'],
  CORRECT: ['我昨天去商店买东西了。', '我喜欢学习中文因为很有意思。', '请帮我检查 câu tiếng Trung của tôi'],
  PRACTICE: ['Cho tôi một câu hỏi HSK 2 về gia đình', 'Luyện đặt câu với 虽然…但是…', 'Kiểm tra nhanh từ vựng chủ đề ăn uống'],
  CONVERSATION: [],
};

const newId = () => globalThis.crypto?.randomUUID?.() ?? `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const timestampNow = () => new Date().toISOString();

interface AITutorChatViewProps {
  initialContext?: AITutorContext | null;
}

export const AITutorChatView: React.FC<AITutorChatViewProps> = ({ initialContext }) => {
  const [conversationId, setConversationId] = useState(newId);
  const [messages, setMessages] = useState<AITutorMessage[]>([]);
  const [mode, setMode] = useState<AITutorMode>('ASK');
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const conversationRef = useRef(conversationId);
  const requestRef = useRef<AbortController | null>(null);

  const startNewChat = () => {
    requestRef.current?.abort();
    const nextId = newId();
    conversationRef.current = nextId;
    setConversationId(nextId);
    setMessages([]);
    setDraft('');
    setError(null);
    setFailedMessage(null);
    setPending(false);
    busyRef.current = false;
  };

  const send = async (value = draft) => {
    const query = value.trim();
    if (!query || busyRef.current) return;
    const requestConversationId = conversationRef.current;
    const controller = new AbortController();
    requestRef.current = controller;
    busyRef.current = true;
    setPending(true);
    setError(null);
    setFailedMessage(null);
    setDraft('');

    const userMessage: AITutorMessage = {
      id: newId(), conversationId: requestConversationId, role: 'user', content: query, createdAt: timestampNow(),
    };
    const history = AITutorService.buildHistoryFromMessages(messages);
    setMessages((current) => [...current, userMessage]);
    requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    });

    try {
      const response = await AITutorService.sendChatMessage({
        conversationId: requestConversationId,
        message: query,
        mode,
        context: initialContext ?? { source: 'general', languagePreference: 'Vietnamese' },
        history,
      }, { signal: controller.signal });
      if (conversationRef.current !== requestConversationId || controller.signal.aborted) return;

      const assistantMessage: AITutorMessage = {
        id: newId(), conversationId: requestConversationId, role: 'assistant',
        content: response.type === 'markdown'
          ? response.markdownFallback || response.summary || ''
          : response.summary || '',
        structuredResponse: response,
        createdAt: timestampNow(),
      };
      setMessages((current) => [...current, assistantMessage]);
    } catch (cause) {
      if (controller.signal.aborted || conversationRef.current !== requestConversationId) return;
      setMessages((current) => current.filter((item) => item.id !== userMessage.id));
      setDraft(query);
      setFailedMessage(query);
      setError(AITutorService.getErrorMessage(cause));
    } finally {
      if (conversationRef.current === requestConversationId && requestRef.current === controller) {
        busyRef.current = false;
        setPending(false);
        requestRef.current = null;
      }
    }
  };

  const handleComposerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <div className="aitw-chat">
      <div className="aitw-chat-topline">
        <div className="aitw-chat-label">
          <span className="aitw-chat-label-icon"><MessageCircle size={16} aria-hidden="true" /></span>
          <div><strong>Hỏi trợ giảng</strong><span>Phản hồi theo bài học và câu hỏi của bạn</span></div>
        </div>
        <button type="button" className="aitw-quiet-button" onClick={startNewChat} disabled={pending}>
          <Plus size={16} aria-hidden="true" /><span>Phiên mới</span>
        </button>
      </div>

      <div className="aitw-chat-modes" role="group" aria-label="Kiểu trợ giúp">
        {MODES.map((item) => (
          <button key={item.id} type="button" className={mode === item.id ? 'is-active' : ''}
            aria-pressed={mode === item.id} disabled={pending} onClick={() => setMode(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="aitw-thread" ref={scrollRef} aria-live="polite" aria-busy={pending}>
        {messages.length === 0 ? (
          <div className="aitw-empty-chat">
            <div className="aitw-empty-mark" aria-hidden="true"><Sparkles size={20} /></div>
            <h2>Bạn đang học phần nào?</h2>
            <p>Đặt câu hỏi bằng tiếng Việt hoặc gửi câu tiếng Trung để được giải thích.</p>
            <div className="aitw-prompt-list">
              {SUGGESTIONS[mode].map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => void send(suggestion)} disabled={pending}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="aitw-message-list">
            {messages.map((message) => (
              <AITutorMessageItem key={message.id} message={message} onActionClick={(action) => { setDraft(action); }} />
            ))}
            {pending && <div className="aitw-generating" role="status"><LoaderCircle size={16} className="aitw-spin" /> Đang tạo lời giải…</div>}
          </div>
        )}
      </div>

      {(error || failedMessage) && (
        <div className="aitw-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => failedMessage && void send(failedMessage)} disabled={pending}>
            <RotateCcw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      )}

      <form className="aitw-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label className="aitw-sr-only" htmlFor="aitw-question">Câu hỏi cho trợ giảng</label>
        <textarea id="aitw-question" value={draft} onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleComposerKeyDown} maxLength={4000} rows={2} disabled={pending}
          placeholder="Viết câu hỏi hoặc dán câu tiếng Trung cần giải thích…" />
        <div className="aitw-composer-footer">
          <span>Enter để gửi · Shift + Enter xuống dòng · tối đa 4.000 ký tự</span>
          <button type="submit" className="aitw-send-button" disabled={pending || !draft.trim()} aria-label="Gửi câu hỏi">
            {pending ? <LoaderCircle size={17} className="aitw-spin" /> : <Send size={16} aria-hidden="true" />}
            <span>Gửi</span>
          </button>
        </div>
      </form>
      <span className="aitw-sr-only" aria-live="polite">{conversationId}</span>
    </div>
  );
};
