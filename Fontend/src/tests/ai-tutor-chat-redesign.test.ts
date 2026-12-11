import { describe, expect, test } from 'bun:test';
import { ContextBuilder } from '../features/ai-tutor/services/ContextBuilder';
import { AITutorService } from '../features/ai-tutor/services/AITutorService';

describe('AI Tutor learning context and request history', () => {
  test('keeps vocabulary and lesson context intact for the real AI Tutor API request', () => {
    const context = ContextBuilder.build('vocabulary', {
      hskLevel: 4,
      vocabularyWord: { hanzi: '安排', pinyin: 'ānpái', meaning: 'sắp xếp' },
      grammarPoints: ['把字句', '结果补语', '时间表达', 'unused'],
    });
    expect(context.hskLevel).toBe(4);
    expect(context.vocabularyWord).toEqual({ hanzi: '安排', pinyin: 'ānpái', meaning: 'sắp xếp' });
    expect(context.grammarPoints).toEqual(['把字句', '结果补语', '时间表达']);
  });

  test('maps real user and structured assistant turns to bounded history, excluding welcome/system rows', () => {
    const turns = AITutorService.buildHistoryFromMessages([
      { id: 'msg-welcome', conversationId: 'chat-1', role: 'assistant', content: 'Welcome', createdAt: '' },
      { id: 'user-1', conversationId: 'chat-1', role: 'user', content: 'Giải thích 你好', createdAt: '' },
      {
        id: 'assistant-1', conversationId: 'chat-1', role: 'assistant', createdAt: '',
        structuredResponse: {
          type: 'structured', summary: '你好 là xin chào', blocks: [
            { type: 'chinese_example', hanzi: '你好', pinyin: 'nǐ hǎo', vietnamese: 'xin chào' },
          ], suggestedActions: [],
        },
      },
      { id: 'system-1', conversationId: 'chat-1', role: 'system', content: 'hidden', createdAt: '' },
    ]);
    expect(turns).toEqual([
      { role: 'user', content: 'Giải thích 你好' },
      { role: 'assistant', content: '你好 là xin chào\n你好 (nǐ hǎo) - xin chào' },
    ]);
  });

  test('truncates history and never accepts unknown response block types as renderable content', () => {
    const turns = Array.from({ length: 12 }, (_, index) => ({
      id: `u-${index}`, conversationId: 'chat', role: 'user' as const, content: `câu ${index}`, createdAt: '',
    }));
    expect(AITutorService.buildHistoryFromMessages(turns, 8)).toHaveLength(8);
    const normalized = AITutorService.normalizeResponse({
      type: 'structured', summary: 'Nội dung', blocks: [{ type: 'html', content: '<script>alert(1)</script>' }],
    });
    expect(normalized.type).toBe('markdown');
    expect(normalized.blocks).toEqual([]);
  });
});
