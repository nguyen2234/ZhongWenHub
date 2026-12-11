import React from 'react';
import { Lightbulb, Info } from 'lucide-react';
import type { AIExplanationBlockData } from '../../types';

interface AIExplanationBlockProps { data: AIExplanationBlockData; }

export const AIExplanationBlock: React.FC<AIExplanationBlockProps> = ({ data }) => (
  <section className="aitw-structured-block">
    <h3 className="aitw-structured-title"><Lightbulb size={15} aria-hidden="true" />{data.title || 'Giải thích'}</h3>
    <div className="aitw-structured-copy">{data.content}</div>
    {data.note && <p className="aitw-structured-note"><Info size={14} aria-hidden="true" />{data.note}</p>}
  </section>
);
