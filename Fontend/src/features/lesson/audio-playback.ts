export interface AudioPlaybackElement {
  onended: ((this: GlobalEventHandlers, event: Event) => unknown) | null;
  onerror: ((this: GlobalEventHandlers, event: Event) => unknown) | null;
  play: () => Promise<void> | void;
  pause?: () => void;
  currentTime?: number;
  playbackRate?: number;
}

export interface AudioPlaybackEnvironment {
  createAudio: (url: string) => AudioPlaybackElement;
  resolveUrl: (url: string) => string;
  speak: (text: string, isSlow: boolean, onStart: () => void, onEnd: () => void, onError: () => void) => void;
  cancelSpeech?: () => void;
}

export interface PronunciationRequest {
  key: string;
  text: string;
  audioUrl?: string;
  isSlow?: boolean;
  onStateChange?: (playing: boolean) => void;
  onFinished?: () => void;
}

export interface PronunciationPlaybackManager {
  play: (request: PronunciationRequest) => void;
  stop: () => void;
  stopIfActive: (key: string) => void;
}

/** Owns deliberate pronunciation playback across the app. Generation guards
 * make callbacks from cancelled or slow audio requests harmless. */
export function createPronunciationPlaybackManager(environment: AudioPlaybackEnvironment): PronunciationPlaybackManager {
  let generation = 0;
  let activeKey: string | null = null;
  let activeAudio: AudioPlaybackElement | null = null;
  let setActiveState: ((playing: boolean) => void) | undefined;
  const clear = () => {
    activeAudio?.pause?.();
    if (activeAudio && typeof activeAudio.currentTime === 'number') activeAudio.currentTime = 0;
    activeAudio = null;
    environment.cancelSpeech?.();
    setActiveState?.(false);
    setActiveState = undefined;
    activeKey = null;
  };
  const stop = () => { generation += 1; clear(); };
  const play = ({ key, text, audioUrl, isSlow = false, onStateChange, onFinished }: PronunciationRequest) => {
    if (!text.trim() || activeKey === key) return;
    stop();
    const run = ++generation;
    activeKey = key;
    setActiveState = onStateChange;
    const isCurrent = () => generation === run && activeKey === key;
    const finish = () => {
      if (!isCurrent()) return;
      activeAudio = null;
      activeKey = null;
      setActiveState?.(false);
      setActiveState = undefined;
      onFinished?.();
    };
    const speakFallback = (afterAudioFailure = false) => {
      if (!isCurrent()) return;
      activeAudio = null;
      if (afterAudioFailure) onStateChange?.(false);
      try { environment.speak(text, isSlow, () => { if (isCurrent()) onStateChange?.(true); }, finish, finish); } catch { finish(); }
    };
    if (!audioUrl) { speakFallback(); return; }
    try {
      const audio = environment.createAudio(environment.resolveUrl(audioUrl));
      activeAudio = audio;
      if (isSlow && typeof audio.playbackRate === 'number') audio.playbackRate = 0.75;
      onStateChange?.(true);
      audio.onended = finish;
      audio.onerror = () => { if (isCurrent()) speakFallback(true); };
      const result = audio.play();
      if (result && typeof result.catch === 'function') void result.catch(() => { if (isCurrent()) speakFallback(true); });
    } catch { speakFallback(true); }
  };
  return { play, stop, stopIfActive: (key) => { if (activeKey === key) stop(); } };
}

const browserEnvironment: AudioPlaybackEnvironment = {
  createAudio: (url) => new Audio(url),
  resolveUrl: (url) => url.startsWith('http') ? url : `${(import.meta.env.BASE_URL || '/').replace(/\/$/, '')}/${url.replace(/^\//, '')}`,
  cancelSpeech: () => { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); },
  speak: (text, isSlow, onStart, onEnd, onError) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { onError(); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN'; utterance.rate = isSlow ? 0.65 : 0.95;
    utterance.onstart = onStart; utterance.onend = onEnd; utterance.onerror = onError;
    window.speechSynthesis.speak(utterance);
  },
};

export const pronunciationPlayback = createPronunciationPlaybackManager(browserEnvironment);

export function playPronunciation(
  environment: AudioPlaybackEnvironment,
  text: string,
  audioUrl: string | undefined,
  isSlow: boolean,
  setPlaying: (playing: boolean) => void
): void {
  createPronunciationPlaybackManager(environment).play({ key: `legacy:${text}:${audioUrl ?? ''}:${isSlow}`, text, audioUrl, isSlow, onStateChange: setPlaying });
}
