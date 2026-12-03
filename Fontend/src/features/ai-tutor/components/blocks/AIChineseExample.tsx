import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { AIChineseExampleData } from '../../types';

interface AIChineseExampleProps { data: AIChineseExampleData; }

export const AIChineseExample: React.FC<AIChineseExampleProps> = ({ data }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const handleSpeak = () => {
    if (!canSpeak || isPlaying) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(data.hanzi);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.85;
    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => setIsPlaying(false);
    setIsPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section className="aitw-example-block">
      <div className="aitw-example-copy">
        <p className="aitw-example-hanzi" lang="zh">{data.hanzi}</p>
        <p className="aitw-example-pinyin">{data.pinyin}</p>
        <p className="aitw-example-translation">{data.vietnamese}</p>
      </div>
      {canSpeak && <button type="button" className="aitw-audio-button" onClick={handleSpeak} disabled={isPlaying} aria-label={isPlaying ? 'Đang phát phát âm tiếng Trung' : 'Nghe phát âm tiếng Trung'}>
        <Volume2 size={16} aria-hidden="true" />
      </button>}
    </section>
  );
};
