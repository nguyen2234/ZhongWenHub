import { useEffect, useRef, useState } from 'react';
import { loadYouTubeIFrameAPI } from '../adapters/YouTubeIFrameAdapter';

export interface LearningYouTubePlayer {
  getCurrentTime(): number;
  getPlayerState(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  destroy(): void;
}

interface YouTubeApi {
  Player: new (element: HTMLElement, options: {
    videoId: string;
    host: string;
    playerVars: Record<string, string | number>;
    events: { onReady: (event: { target: LearningYouTubePlayer }) => void };
  }) => LearningYouTubePlayer;
}

export function YouTubeLearningPlayer({ embedUrl, title, nativeCaptions, onTime, onReady, onFallback }: {
  embedUrl: string;
  title: string;
  nativeCaptions: boolean;
  onTime: (seconds: number) => void;
  onReady: (player: LearningYouTubePlayer | null) => void;
  onFallback: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onTime, onReady, onFallback });
  useEffect(() => { callbacks.current = { onTime, onReady, onFallback }; }, [onTime, onReady, onFallback]);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    let disposed = false;
    let player: LearningYouTubePlayer | null = null;
    let timer: number | undefined;
    const mount = document.createElement('div');
    host.appendChild(mount);
    void loadYouTubeIFrameAPI().then(() => {
      if (disposed) return;
      const api = window.YT as YouTubeApi;
      player = new api.Player(mount, {
        videoId: new URL(embedUrl).pathname.split('/').pop() || '',
        host: 'https://www.youtube-nocookie.com',
        playerVars: { playsinline: 1, rel: 0, cc_load_policy: nativeCaptions ? 1 : 0, cc_lang_pref: 'zh', origin: window.location.origin },
        events: { onReady: event => {
          if (disposed) return;
          callbacks.current.onReady(event.target);
          timer = window.setInterval(() => {
            if (!player) return;
            const state = player.getPlayerState();
            // YouTube can seek while paused. Keep the transcript in sync then too.
            if (state === 1 || state === 2) callbacks.current.onTime(player.getCurrentTime());
          }, 250);
        } },
      });
    }).catch(() => {
      if (!disposed) {
        setFallback(true);
        callbacks.current.onFallback();
      }
    });
    return () => {
      disposed = true;
      window.clearInterval(timer);
      callbacks.current.onReady(null);
      player?.destroy();
      host.replaceChildren();
    };
  }, [embedUrl, nativeCaptions]);

  if (fallback) return <iframe title={title} src={embedUrl + (nativeCaptions ? '&cc_load_policy=1&cc_lang_pref=zh' : '')}
    allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
  return <div className="student-youtube-player" ref={container} aria-label={title} />;
}
