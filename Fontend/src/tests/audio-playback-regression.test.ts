import { describe, expect, it } from 'bun:test';
import { createPronunciationPlaybackManager, type AudioPlaybackElement } from '../features/lesson/audio-playback';

interface FakeAudio extends AudioPlaybackElement { pauses: number; }

function setup() {
  const audios: FakeAudio[] = [];
  const spoken: string[] = [];
  const manager = createPronunciationPlaybackManager({
    createAudio: () => {
      const audio: FakeAudio = { onended: null, onerror: null, pauses: 0, pause() { this.pauses += 1; }, play: () => undefined };
      audios.push(audio);
      return audio;
    },
    resolveUrl: (url) => url,
    cancelSpeech: () => undefined,
    speak: (text, _slow, onStart) => { spoken.push(text); onStart(); },
  });
  return { manager, audios, spoken };
}

describe('shared pronunciation playback', () => {
  it('starts exactly once for one click and ignores ten repeated clicks while active', () => {
    const { manager, audios } = setup();
    for (let index = 0; index < 10; index += 1) manager.play({ key: 'word-1', text: '你好', audioUrl: '/nihao.mp3' });
    expect(audios).toHaveLength(1);
  });

  it('stops the old item when a different item is selected and ignores its late events', () => {
    const { manager, audios, spoken } = setup();
    manager.play({ key: 'first', text: '第一', audioUrl: '/first.mp3' });
    manager.play({ key: 'second', text: '第二', audioUrl: '/second.mp3' });
    expect(audios).toHaveLength(2);
    expect(audios[0].pauses).toBe(1);
    audios[0].onerror?.(new Event('error'));
    expect(spoken).toEqual([]);
  });

  it('allows replay after ended and drops a delayed failed request after a newer request', () => {
    const { manager, audios, spoken } = setup();
    manager.play({ key: 'same', text: '再见', audioUrl: '/one.mp3' });
    audios[0].onended?.(new Event('ended'));
    manager.play({ key: 'same', text: '再见', audioUrl: '/one.mp3' });
    expect(audios).toHaveLength(2);
    manager.play({ key: 'newer', text: '新的', audioUrl: '/new.mp3' });
    audios[1].onerror?.(new Event('error'));
    expect(spoken).toEqual([]);
  });

  it('stops active playback during route cleanup, including StrictMode-style repeated cleanup', () => {
    const { manager, audios } = setup();
    manager.play({ key: 'route-page', text: '页面', audioUrl: '/page.mp3' });
    manager.stopIfActive('route-page');
    manager.stopIfActive('route-page');
    expect(audios[0].pauses).toBe(1);
  });
});
