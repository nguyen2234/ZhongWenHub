export interface AudioPlaybackElement {
  onended: ((this: GlobalEventHandlers, event: Event) => unknown) | null;
  onerror: ((this: GlobalEventHandlers, event: Event) => unknown) | null;
  play: () => Promise<void> | void;
}

export interface AudioPlaybackEnvironment {
  createAudio: (url: string) => AudioPlaybackElement;
  resolveUrl: (url: string) => string;
  speak: (text: string, isSlow: boolean, onStart: () => void, onEnd: () => void, onError: () => void) => void;
}

export function playPronunciation(
  environment: AudioPlaybackEnvironment,
  text: string,
  audioUrl: string | undefined,
  isSlow: boolean,
  setPlaying: (playing: boolean) => void
): void {
  const playSpeechFallback = () => environment.speak(
    text,
    isSlow,
    () => setPlaying(true),
    () => setPlaying(false),
    () => setPlaying(false)
  );

  if (!audioUrl) {
    playSpeechFallback();
    return;
  }

  const audio = environment.createAudio(environment.resolveUrl(audioUrl));
  setPlaying(true);
  audio.onended = () => setPlaying(false);
  audio.onerror = () => {
    setPlaying(false);
    playSpeechFallback();
  };

  try {
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      void result.catch(() => {
        setPlaying(false);
        playSpeechFallback();
      });
    }
  } catch {
    setPlaying(false);
    playSpeechFallback();
  }
}
