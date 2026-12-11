import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type { AICorrectionBlockData } from '../../types';

interface AICorrectionBlockProps { data: AICorrectionBlockData; }

export const AICorrectionBlock: React.FC<AICorrectionBlockProps> = ({ data }) => (
  <section className="aitw-structured-block aitw-correction-response">
    <h3 className="aitw-structured-title"><Check size={15} aria-hidden="true" />Sửa câu</h3>
    <div className="aitw-comparison">
      <div className="aitw-original-sentence">
        <span>Câu gốc</span>
        <p lang="zh">{data.diffItems.map((part, index) => (
          <span key={index} className={part.type === 'removed' ? 'is-removed' : part.type === 'added' ? 'is-added' : ''}>{part.text}</span>
        ))}</p>
      </div>
      <div className="aitw-correction-divider"><ArrowRight size={14} aria-hidden="true" /> Cách diễn đạt tự nhiên</div>
      <div className="aitw-corrected-sentence">
        <p lang="zh">{data.correctedSentence}</p>
        <span>{data.pinyin}</span>
        <span>{data.vietnamese}</span>
      </div>
    </div>
    <p className="aitw-structured-copy">{data.explanation}</p>
  </section>
);
