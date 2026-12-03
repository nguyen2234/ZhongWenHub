import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, CircleStop, LoaderCircle, MessagesSquare, Mic, Plus, Send, Volume2 } from 'lucide-react';
import { aiLearningEngineService, type AiConversationSession, type ConversationScenario } from '../../ai/services/ai-learning-engine.service';
import { speakingService } from '../../ai/services/speaking.service';

const errorText = (error: unknown) => error instanceof Error ? error.message : 'Không thể kết nối với dịch vụ hội thoại. Vui lòng thử lại.';
const sortSessions = (items: AiConversationSession[]) => [...items].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
type RefCell<T> = { current: T };
const invalidateSequence = (sequence: RefCell<number>) => { sequence.current += 1; };
const stopRecorder = (recorder: RefCell<MediaRecorder | null>, sendIntent: RefCell<boolean>) => {
  sendIntent.current = false;
  if (recorder.current?.state === 'recording') recorder.current.stop();
};
const stopMediaTracks = (stream: RefCell<MediaStream | null>) => {
  stream.current?.getTracks().forEach((track) => track.stop());
  stream.current = null;
};

export const AITutorConversationWorkspace: React.FC = () => {
  const [scenarios, setScenarios] = useState<ConversationScenario[]>([]);
  const [sessions, setSessions] = useState<AiConversationSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<AiConversationSession | null>(null);
  const [scenarioCode, setScenarioCode] = useState('');
  const [hskLevel, setHskLevel] = useState(1);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pending, setPending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [indexReloadKey, setIndexReloadKey] = useState(0);
  const currentIdRef = useRef<string | null>(null);
  const requestSequence = useRef(0);
  const busyRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioIntentRef = useRef(false);

  const discardRecording = () => {
    stopRecorder(mediaRecorderRef, audioIntentRef);
    setRecording(false);
  };

  useEffect(() => {
    let live = true;
    Promise.allSettled([aiLearningEngineService.getScenarios(), aiLearningEngineService.listConversations()])
      .then(([scenarioResult, sessionResult]) => {
        if (!live) return;
        if (scenarioResult.status === 'fulfilled') {
          setScenarios(scenarioResult.value);
          setScenarioCode((current) => current || scenarioResult.value[0]?.code || '');
        } else setError(errorText(scenarioResult.reason));
        if (sessionResult.status === 'fulfilled') setSessions(sortSessions(sessionResult.value));
        else setError(errorText(sessionResult.reason));
      })
      .finally(() => { if (live) setLoading(false); });
    return () => {
      live = false;
      invalidateSequence(requestSequence);
      stopRecorder(mediaRecorderRef, audioIntentRef);
      stopMediaTracks(mediaStreamRef);
    };
  }, [indexReloadKey]);

  const reloadIndex = () => {
    setError(null);
    setLoading(true);
    setIndexReloadKey((value) => value + 1);
  };

  const selectSession = async (id: string) => {
    discardRecording();
    currentIdRef.current = id;
    setActiveId(id);
    setActiveSession(null);
    setDraft('');
    setError(null);
    setRetryMessage(null);
    setLoadingDetail(true);
    const sequence = ++requestSequence.current;
    try {
      const detail = await aiLearningEngineService.getConversation(id);
      if (currentIdRef.current === id && requestSequence.current === sequence) setActiveSession(detail);
    } catch (cause) {
      if (currentIdRef.current === id && requestSequence.current === sequence) setError(errorText(cause));
    } finally {
      if (currentIdRef.current === id && requestSequence.current === sequence) setLoadingDetail(false);
    }
  };

  const startSession = async () => {
    if (!scenarioCode || busyRef.current) return;
    discardRecording();
    busyRef.current = true;
    setPending(true);
    setError(null);
    setRetryMessage(null);
    try {
      const created = await aiLearningEngineService.startConversation({
        hskLevel, scenarioCode, showPinyin: true, showVietnamese: true,
      });
      currentIdRef.current = created.id;
      setActiveId(created.id);
      setActiveSession(created);
      setSessions((current) => sortSessions([created, ...current.filter((item) => item.id !== created.id)]));
      setDraft('');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  };

  const refreshAfterFailure = async (sessionId: string, sentText: string) => {
    try {
      const fresh = await aiLearningEngineService.getConversation(sessionId);
      if (currentIdRef.current !== sessionId) return;
      setActiveSession(fresh);
      const wasCommitted = fresh.messages.some((message) => message.role === 'user' && message.contentZh === sentText);
      if (wasCommitted) {
        setRetryMessage(null);
        setDraft('');
        setError('Tin nhắn đã được lưu. Đã tải lại phiên để tránh gửi trùng.');
      } else {
        setRetryMessage(sentText);
        setDraft(sentText);
        setError('Chưa nhận được phản hồi. Bạn có thể thử gửi lại.');
      }
    } catch {
      if (currentIdRef.current === sessionId) {
        setRetryMessage(null);
        setDraft(sentText);
        setError('Không xác định được tin nhắn đã lưu hay chưa. Tải lại phiên trước khi gửi lại để tránh trùng nội dung.');
      }
    }
  };

  const sendText = async (text = draft) => {
    const message = text.trim();
    const sessionId = activeSession?.id;
    if (!message || !sessionId || activeSession?.status !== 'ACTIVE' || busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    setError(null);
    setRetryMessage(null);
    setDraft('');
    try {
      const updated = await aiLearningEngineService.sendConversationMessage(sessionId, { message });
      setSessions((current) => sortSessions([updated, ...current.filter((item) => item.id !== updated.id)]));
      if (currentIdRef.current === sessionId) setActiveSession(updated);
    } catch {
      await refreshAfterFailure(sessionId, message);
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  };

  const sendAudio = async (blob: Blob, sessionId: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    setRecording(false);
    setError(null);
    try {
      const updated = await speakingService.sendConversationAudioMessage(sessionId, blob, activeSession?.showVietnamese ?? true);
      if (currentIdRef.current === sessionId) {
        setActiveSession(updated);
        setSessions((current) => sortSessions([updated, ...current.filter((item) => item.id !== updated.id)]));
      }
    } catch (cause) {
      if (currentIdRef.current === sessionId) setError(errorText(cause));
    } finally {
      busyRef.current = false;
      setPending(false);
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      audioIntentRef.current = true;
      mediaRecorderRef.current.stop();
      return;
    }
    if (!activeSession || busyRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Trình duyệt này chưa hỗ trợ ghi âm. Bạn vẫn có thể nhập câu trả lời bằng văn bản.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        const shouldSend = audioIntentRef.current;
        audioIntentRef.current = false;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (shouldSend && blob.size > 0 && activeSession) void sendAudio(blob, activeSession.id);
        else mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      };
      mediaRecorderRef.current = recorder;
      audioIntentRef.current = false;
      recorder.start();
      setRecording(true);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'NotAllowedError'
        ? 'Bạn chưa cấp quyền dùng micro. Hãy cho phép truy cập micro hoặc tiếp tục bằng văn bản.'
        : 'Không thể bật micro lúc này. Bạn vẫn có thể nhập câu trả lời bằng văn bản.');
    }
  };

  const updatePreference = async (key: 'showPinyin' | 'showVietnamese', value: boolean) => {
    if (!activeSession || activeSession[key] === value) return;
    const previous = activeSession;
    setActiveSession({ ...activeSession, [key]: value });
    try {
      const updated = await aiLearningEngineService.updateConversationPreferences(activeSession.id, {
        showPinyin: key === 'showPinyin' ? value : activeSession.showPinyin,
        showVietnamese: key === 'showVietnamese' ? value : activeSession.showVietnamese,
      });
      if (currentIdRef.current === updated.id) setActiveSession(updated);
    } catch (cause) {
      if (currentIdRef.current === previous.id) setActiveSession(previous);
      setError(errorText(cause));
    }
  };

  const endSession = async () => {
    if (!activeSession || activeSession.status !== 'ACTIVE' || busyRef.current) return;
    busyRef.current = true;
    setPending(true);
    try {
      const ended = await aiLearningEngineService.endConversation(activeSession.id);
      if (currentIdRef.current === ended.id) setActiveSession(ended);
      setSessions((current) => current.map((item) => item.id === ended.id ? ended : item));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  };

  return (
    <div className="aitw-practice">
      <aside className="aitw-history" aria-label="Lịch sử hội thoại">
        <div className="aitw-history-heading">
          <div><strong>Phiên đã lưu</strong><span>Hội thoại thật của bạn</span></div>
          <span className="aitw-history-count">{sessions.length}</span>
        </div>
        <div className="aitw-history-list">
          {loading ? <div className="aitw-history-loading"><LoaderCircle size={16} className="aitw-spin" /> Đang tải phiên…</div> : null}
          {!loading && sessions.length === 0 && <p className="aitw-history-empty">Các phiên luyện tập sẽ xuất hiện ở đây sau khi bạn bắt đầu.</p>}
          {sessions.map((item) => (
            <button key={item.id} type="button" className={`aitw-history-item ${item.id === activeId ? 'is-active' : ''}`}
              aria-current={item.id === activeId ? 'page' : undefined} onClick={() => void selectSession(item.id)}>
              <span className="aitw-history-title">{item.scenarioTitle}</span>
              <span className="aitw-history-meta">HSK {item.hskLevel} <span aria-hidden="true">·</span> {item.messageCount} lượt <span className="aitw-history-status">{item.status === 'ACTIVE' ? 'Đang học' : 'Đã kết thúc'}</span></span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="aitw-start-panel">
          <h3>Bắt đầu tình huống</h3>
          <label htmlFor="aitw-scenario">Chủ đề</label>
          <select id="aitw-scenario" value={scenarioCode} onChange={(event) => setScenarioCode(event.target.value)} disabled={loading || pending || scenarios.length === 0}>
            {scenarios.map((scenario) => <option key={scenario.code} value={scenario.code}>{scenario.titleVi}</option>)}
          </select>
          {scenarios.find((item) => item.code === scenarioCode)?.descriptionVi && <p>{scenarios.find((item) => item.code === scenarioCode)?.descriptionVi}</p>}
          <label htmlFor="aitw-hsk">Trình độ</label>
          <select id="aitw-hsk" value={hskLevel} onChange={(event) => setHskLevel(Number(event.target.value))} disabled={pending}>
            {[1, 2, 3, 4].map((level) => <option key={level} value={level}>HSK {level}</option>)}
          </select>
          <button type="button" className="aitw-start-button" onClick={() => void startSession()} disabled={loading || pending || !scenarioCode}>
            <Plus size={16} aria-hidden="true" /> Tạo phiên mới
          </button>
        </div>
      </aside>

      <section className="aitw-practice-main" aria-label="Không gian hội thoại">
        {loadingDetail ? (
          <div className="aitw-practice-state" role="status"><LoaderCircle size={20} className="aitw-spin" /> Đang mở phiên hội thoại…</div>
        ) : activeSession ? (
          <>
            <header className="aitw-practice-header">
              <div><span className="aitw-eyebrow">{activeSession.scenarioTitle}</span><h2>HSK {activeSession.hskLevel} <span>·</span> Luyện hội thoại</h2></div>
              <div className="aitw-practice-options">
                <label><input type="checkbox" checked={activeSession.showPinyin} onChange={(event) => void updatePreference('showPinyin', event.target.checked)} /> Pinyin</label>
                <label><input type="checkbox" checked={activeSession.showVietnamese} onChange={(event) => void updatePreference('showVietnamese', event.target.checked)} /> Nghĩa Việt</label>
                {activeSession.status === 'ACTIVE' && <button type="button" className="aitw-end-button" onClick={() => void endSession()} disabled={pending}>Kết thúc phiên</button>}
                {activeSession.status !== 'ACTIVE' && <span className="aitw-ended-label"><Check size={14} /> Đã kết thúc</span>}
              </div>
            </header>
            <div className="aitw-dialogue" key={activeSession.id} aria-live="polite" aria-busy={pending}>
              {activeSession.messages.map((message) => (
                <article className={`aitw-dialogue-message ${message.role === 'user' ? 'is-user' : 'is-assistant'}`} key={message.id}>
                  <div className="aitw-dialogue-role">{message.role === 'user' ? 'Bạn' : 'Bạn đồng hành'}</div>
                  <p className="aitw-dialogue-hanzi" lang="zh">{message.contentZh}</p>
                  {activeSession.showPinyin && message.pinyin && <p className="aitw-dialogue-pinyin">{message.pinyin}</p>}
                  {activeSession.showVietnamese && message.contentVi && <p className="aitw-dialogue-vietnamese">{message.contentVi}</p>}
                  {message.correction?.hasError && (
                    <div className="aitw-correction">
                      <strong>{message.correction.errorCategory || 'Gợi ý diễn đạt'}</strong>
                      {message.correction.explanationVi && <p>{message.correction.explanationVi}</p>}
                      {message.correction.naturalSuggestionZh && <p lang="zh">{message.correction.naturalSuggestionZh}</p>}
                      {activeSession.showPinyin && message.correction.naturalSuggestionPinyin && <p>{message.correction.naturalSuggestionPinyin}</p>}
                      {activeSession.showVietnamese && message.correction.naturalSuggestionVi && <p>{message.correction.naturalSuggestionVi}</p>}
                    </div>
                  )}
                  {message.suggestedReplies.length > 0 && message.role === 'assistant' && (
                    <div className="aitw-reply-suggestions" aria-label="Câu trả lời gợi ý">
                      {message.suggestedReplies.map((reply) => <button type="button" key={reply} onClick={() => setDraft(reply)} disabled={pending || activeSession.status !== 'ACTIVE'}>{reply}</button>)}
                    </div>
                  )}
                </article>
              ))}
              {pending && <div className="aitw-generating" role="status"><LoaderCircle size={16} className="aitw-spin" /> Đang chờ phản hồi…</div>}
            </div>
            {error && <div className="aitw-error" role="alert"><span>{error}</span>{retryMessage && <button type="button" onClick={() => void sendText(retryMessage)} disabled={pending}>Thử gửi lại</button>}</div>}
            {activeSession.status === 'ACTIVE' ? (
              <form className="aitw-composer" onSubmit={(event) => { event.preventDefault(); void sendText(); }}>
                <label className="aitw-sr-only" htmlFor="aitw-dialogue-reply">Câu trả lời của bạn</label>
                <textarea id="aitw-dialogue-reply" value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} maxLength={800} disabled={pending} placeholder="Nhập câu trả lời bằng tiếng Trung…" />
                <div className="aitw-composer-footer">
                  <span>Phản hồi được lưu vào phiên này · tối đa 800 ký tự</span>
                  <div className="aitw-composer-actions">
                    <button type="button" className={`aitw-record-button ${recording ? 'is-recording' : ''}`} onClick={() => void toggleRecording()} disabled={pending} aria-label={recording ? 'Dừng ghi âm và gửi' : 'Ghi âm câu trả lời'}>
                      {recording ? <CircleStop size={17} /> : <Mic size={17} />}<span>{recording ? 'Dừng & gửi' : 'Ghi âm'}</span>
                    </button>
                    <button type="submit" className="aitw-send-button" disabled={pending || !draft.trim()} aria-label="Gửi câu trả lời">
                      {pending ? <LoaderCircle size={17} className="aitw-spin" /> : <Send size={16} />}<span>Gửi</span>
                    </button>
                  </div>
                </div>
                <p className="aitw-speech-note"><Volume2 size={13} /> Lời nói được chuyển thành văn bản; hệ thống chưa chấm phát âm.</p>
              </form>
            ) : <div className="aitw-ended-note">Phiên đã kết thúc. Tạo phiên mới để tiếp tục luyện tập.</div>}
          </>
        ) : activeId && error ? (
          <div className="aitw-practice-welcome" role="alert">
            <div className="aitw-empty-mark"><MessagesSquare size={21} aria-hidden="true" /></div>
            <h2>Không mở được phiên này</h2>
            <p>{error}</p>
            <button type="button" className="aitw-start-button aitw-retry-load" onClick={() => void selectSession(activeId)}>Tải lại phiên</button>
          </div>
        ) : (
          <div className="aitw-practice-welcome">
            <div className="aitw-empty-mark"><MessagesSquare size={21} aria-hidden="true" /></div>
            <p className="aitw-eyebrow">LUYỆN PHẢN XẠ TIẾNG TRUNG</p>
            <h2>Chọn một tình huống để bắt đầu</h2>
            <p>Chọn chủ đề và cấp độ HSK. Trợ giảng sẽ mở đầu bằng một câu hội thoại thực tế.</p>
            {error && <div className="aitw-error" role="alert">{error}</div>}
            {scenarios.length === 0 && !loading && <p className="aitw-inline-note">Chưa tải được danh sách tình huống. Hãy thử tải lại trang.</p>}
            {!loading && error && <button type="button" className="aitw-start-button aitw-retry-load" onClick={reloadIndex}>Thử tải lại</button>}
          </div>
        )}
      </section>
    </div>
  );
};
