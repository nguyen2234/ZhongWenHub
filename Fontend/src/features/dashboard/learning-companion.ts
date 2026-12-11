import type { LearningRecommendation } from '../learning/types/learning-state.types';

const ACTIONABLE_DATA_CATEGORIES = new Set<LearningRecommendation['category']>([
  'srs-due',
  'weak-knowledge',
  'resume-lesson',
  'next-lesson',
]);

/** Exclude generic promotional suggestions; show only actions grounded in learner state. */
export function selectLearningCompanionRecommendations(
  recommendations: LearningRecommendation[],
  limit = 3,
): LearningRecommendation[] {
  return recommendations
    .filter((item) => ACTIONABLE_DATA_CATEGORIES.has(item.category) && Boolean(item.destinationRoute))
    .sort((a, b) => a.priority - b.priority)
    .slice(0, limit);
}
