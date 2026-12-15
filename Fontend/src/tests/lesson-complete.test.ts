import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LessonComplete } from '../features/lesson/steps/LessonComplete';
import type { LessonData } from '../features/lesson/types';

const lesson = {
  hanziTitle: '谢谢你', pinyinTitle: 'Xièxie nǐ', vietnameseTitle: 'Cảm ơn bạn',
  xpReward: 50, vocabulary: [], streakDays: 1,
} as unknown as LessonData;
const actions = { onRestartLesson: () => {}, onBackToLearningPath: () => {} };

describe('lesson completion actions', () => {
  it('shows the published next lesson number without arrow icons', () => {
    const html = renderToStaticMarkup(createElement(LessonComplete, {
      lesson, quizScore: 2, totalQuizQuestions: 2, ...actions,
      onNextLesson: () => {}, nextLessonNumber: 3,
    }));
    const buttons = [...html.matchAll(/<button\b[\s\S]*?<\/button>/g)].map((match) => match[0]);
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toContain('BÀI TIẾP THEO (BÀI 3)');
    expect(buttons.join('')).not.toContain('<svg');
    expect(buttons.join('')).not.toContain('➜');
  });

  it('omits the next action when there is no published next lesson', () => {
    const html = renderToStaticMarkup(createElement(LessonComplete, {
      lesson, quizScore: 0, totalQuizQuestions: 0, ...actions,
    }));
    expect(html).not.toContain('BÀI TIẾP THEO');
    expect(html).toContain('Quay lại lộ trình');
    expect(html).not.toContain('NaN');
  });
});
