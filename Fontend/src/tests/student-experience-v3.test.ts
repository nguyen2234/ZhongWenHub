// @ts-ignore
import { describe, expect, it } from 'bun:test';
import { isStudentChatbotVisible } from '../features/ai-tutor/services/student-chatbot-policy';
import { selectLearningCompanionRecommendations } from '../features/dashboard/learning-companion';
import type { LearningRecommendation } from '../features/learning/types/learning-state.types';

describe('Student Experience V3 route and learning companion rules', () => {
  it('shows the contextual tutor only on the explicit Student allowlist', () => {
    expect(isStudentChatbotVisible('/dashboard', true, 'STUDENT')).toBe(true);
    expect(isStudentChatbotVisible('/lesson/42', true, 'STUDENT')).toBe(true);
    expect(isStudentChatbotVisible('/lesson/focus', true, 'STUDENT')).toBe(false);
    expect(isStudentChatbotVisible('/Lesson/Focus/', true, 'STUDENT')).toBe(false);
    expect(isStudentChatbotVisible('/homework/42/run', true, 'STUDENT')).toBe(false);
    expect(isStudentChatbotVisible('/mock-exams/42/run', true, 'STUDENT')).toBe(false);
    expect(isStudentChatbotVisible('/dashboard', true, 'ADMIN')).toBe(false);
    expect(isStudentChatbotVisible('/dashboard', false, 'STUDENT')).toBe(false);
  });

  it('keeps companion suggestions grounded in learner activity and excludes generic filler', () => {
    const recommendation = (category: LearningRecommendation['category'], id: string): LearningRecommendation => ({
      id,
      category,
      priority: category === 'srs-due' ? 1 : 5,
      title: id,
      reason: 'Dựa trên hoạt động học của bạn.',
      actionLabel: 'Mở',
      destinationRoute: '/vocabulary',
    });
    const selected = selectLearningCompanionRecommendations([
      recommendation('skill-practice', 'generic'),
      recommendation('srs-due', 'due-review'),
    ]);

    expect(selected.map((item) => item.id)).toEqual(['due-review']);
  });
});
