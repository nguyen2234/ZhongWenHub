import React, { useState } from 'react';
import { Bot, Check, Copy, UserRound } from 'lucide-react';
import type { AITutorMessage } from '../types';
import { AIBlockRenderer } from './blocks/AIBlockRenderer';

interface AITutorMessageItemProps {
  message: AITutorMessage;
  onActionClick?: (action: string) => void;
}

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**')) return <strong key={index}>{token.slice(2, -2)}</strong>;
    if (token.startsWith('`') && token.endsWith('`')) return <code key={index}>{token.slice(1, -1)}</code>;
    return <React.Fragment key={index}>{token}</React.Fragment>;
  });
}

function renderSafeMarkdown(value: string): React.ReactNode {
  const lines = value.split(/\r?\n/);
  const output: React.ReactNode[] = [];
  let list: string[] = [];
  let code: string[] = [];
  let inCode = false;
  const flushList = (key: string) => {
    if (!list.length) return;
    output.push(<ul key={`list-${key}`}>{list.map((item, i) => <li key={i}>{renderInline(item)}</li>)}</ul>);
    list = [];
  };
  lines.forEach((line, index) => {
    if (line.trim().startsWith('```')) {
      flushList(String(index));
      if (inCode) output.push(<pre key={`code-${index}`}><code>{code.join('\n')}</code></pre>);
      code = [];
      inCode = !inCode;
      return;
    }
    if (inCode) { code.push(line); return; }
    const bullet = line.trim().match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bullet) { list.push(bullet[1]); return; }
    flushList(String(index));
    if (!line.trim()) return;
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    output.push(heading
      ? <h3 key={`h-${index}`}>{renderInline(heading[1])}</h3>
      : <p key={`p-${index}`}>{renderInline(line)}</p>);
  });
  flushList('end');
  if (inCode && code.length) output.push(<pre key="code-end"><code>{code.join('\n')}</code></pre>);
  return output;
}

function getCopyText(message: AITutorMessage): string {
  if (message.role === 'user') return message.content || '';
  const response = message.structuredResponse;
  const blockText = response?.blocks.map((block) => {
    if (block.type === 'explanation') return [block.title, block.content].filter(Boolean).join('\n');
    if (block.type === 'chinese_example') return `${block.hanzi}\n${block.pinyin}\n${block.vietnamese}`;
    if (block.type === 'correction') return `${block.correctedSentence}\n${block.pinyin}\n${block.explanation}`;
    if (block.type === 'practice') return `${block.instruction}\n${block.exercise.promptHanzi ?? ''}`;
    return '';
  }).filter(Boolean).join('\n\n');
  return blockText || response?.markdownFallback || message.content || response?.summary || '';
}

export const AITutorMessageItem: React.FC<AITutorMessageItemProps> = ({ message, onActionClick }) => {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const blocks = message.structuredResponse?.blocks ?? [];
  const fallback = message.structuredResponse?.markdownFallback || message.content || '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getCopyText(message));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* Clipboard may be unavailable on restricted origins. */ }
  };

  return (
    <article className={`aitw-message ${isUser ? 'is-user' : 'is-assistant'}`}>
      <span className="aitw-message-avatar" aria-hidden="true">{isUser ? <UserRound size={15} /> : <Bot size={16} />}</span>
      <div className="aitw-message-content">
        <div className="aitw-message-author">{isUser ? 'Bạn' : 'Trợ giảng'}</div>
        {blocks.length > 0 ? (
          <>
            {message.structuredResponse?.summary && <p className="aitw-message-summary">{message.structuredResponse.summary}</p>}
            <div className="aitw-response-blocks">{blocks.map((block, index) => <AIBlockRenderer key={`${message.id}-${index}`} block={block} />)}</div>
          </>
        ) : (
          <div className="aitw-message-body">{renderSafeMarkdown(fallback)}</div>
        )}
        {!isUser && (
          <div className="aitw-message-actions">
            <button type="button" onClick={() => void copy()} aria-label="Sao chép phản hồi">
              {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Đã sao chép' : 'Sao chép'}
            </button>
          </div>
        )}
        {!isUser && message.structuredResponse?.suggestedActions && message.structuredResponse.suggestedActions.length > 0 && (
          <div className="aitw-followups" aria-label="Câu hỏi gợi ý">
            {message.structuredResponse.suggestedActions.map((action) => (
              <button key={action} type="button" onClick={() => onActionClick?.(action)}>{action}</button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};
