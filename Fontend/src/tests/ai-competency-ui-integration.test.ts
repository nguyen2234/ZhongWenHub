import { describe, expect, it } from 'bun:test';
import type { CompetencyProfile, SkillCompetency } from '../features/ai/services/ai-learning-engine.service';
import { getCompetencyAxes, isCompetencyAssessed } from '../features/ai/components/CompetencyRadarChart';
import { hasCompetencyAssessment, recommendationEvidenceRows, safeRecommendationDestination, weakestAssessedSkill } from '../features/ai/components/competency-utils';

const skill = (overrides: Partial<SkillCompetency> = {}): SkillCompetency => ({
  skillCategory: 'vocabulary', labelVi: 'Từ vựng', totalAttempts: 0, correctAttempts: 0,
  accuracyPercent: 0, masteryScore: 0, masteryPercent: 0, confidenceScore: 0,
  masteryTier: 'NOT_ASSESSED', isMeasuredRealData: false, weakTopics: [], ...overrides,
});

const profile = (macroSkills: SkillCompetency[]): CompetencyProfile => ({
  userId: 'student-1', assessmentStatus: 'IN_PROGRESS', selectedHskLevel: 2,
  estimatedHskLevel: null, confidenceScore: .4, overallMasteryPercent: 0,
  totalEvaluations: 1, unclassifiedEvaluationsCount: 0, hasSpeakingAudioData: false,
  lowReliabilitySessionCount: 0, sessionQualityNoteVi: '',
  speakingAudioNote: '', macroSkills, topWeakConcepts: [], topStrengths: [], lastAssessedAt: '',
});

describe('Student competency UI mapping', () => {
  it('keeps unassessed zero separate from a measured zero', () => {
    const axes = getCompetencyAxes([
      skill(),
      skill({ skillCategory: 'grammar', labelVi: 'Ngữ pháp', totalAttempts: 2, masteryTier: 'NOVICE', isMeasuredRealData: true, masteryPercent: 0 }),
    ]);
    expect(axes.find((axis) => axis.id === 'vocabulary')?.value).toBeNull();
    expect(axes.find((axis) => axis.id === 'grammar')?.value).toBe(0);
    expect(isCompetencyAssessed(axes.find((axis) => axis.id === 'grammar')!.skill!)).toBe(true);
  });

  it('summarizes only measured skills when finding assessment and weakest skill', () => {
    const data = profile([
      skill(),
      skill({ skillCategory: 'reading', labelVi: 'Đọc hiểu', totalAttempts: 4, masteryTier: 'EMERGING', isMeasuredRealData: true, masteryPercent: 35 }),
      skill({ skillCategory: 'listening', labelVi: 'Nghe hiểu', totalAttempts: 3, masteryTier: 'COMPETENT', isMeasuredRealData: true, masteryPercent: 70 }),
    ]);
    expect(hasCompetencyAssessment(data)).toBe(true);
    expect(weakestAssessedSkill(data)?.skillCategory).toBe('reading');
    expect(weakestAssessedSkill(profile([skill()]))).toBeNull();
  });

  it('accepts only supported same-origin recommendation routes and safe parameters', () => {
    expect(safeRecommendationDestination('/learning-path?mode=hsk&level=3')).toBe('/learning-path?mode=hsk&level=3');
    expect(safeRecommendationDestination('/lesson?id=lesson_12')).toBe('/lesson?id=lesson_12');
    expect(safeRecommendationDestination('/lesson/lesson-01')).toBe('/lesson/lesson-01');
    expect(safeRecommendationDestination('/srs-review')).toBe('/vocabulary?mode=flashcard');
    expect(safeRecommendationDestination('/ai-exercises?hsk=2&source=WEAKNESS')).toBe('/ai-exercises?hsk=2&source=WEAKNESS');
    expect(safeRecommendationDestination('//attacker.example/path')).toBeNull();
    expect(safeRecommendationDestination('/lesson?id=javascript:alert(1)')).toBe('/lesson');
    expect(safeRecommendationDestination('/unknown')).toBeNull();
  });

  it('explains weak-skill recommendations from typed server evidence and tolerates missing facts', () => {
    const rows = recommendationEvidenceRows({
      titleVi: 'Từ 测', skillCategory: 'vocabulary', hskLevel: 1,
      totalAttempts: 8, incorrectAttempts: 6, masteryPercent: 31.4,
      confidenceScore: 0.52, evidenceStatus: 'CONFIRMED', knowledgePointId: 'private-id',
    });
    expect(rows).toEqual([
      'Kiến thức: Từ 测 · vocabulary · HSK 1',
      'Bằng chứng: sai 6/8 lượt',
      'Mức thành thạo ước tính: 31%',
      'Độ tin cậy: 52%',
      'Trạng thái: được lặp lại qua nhiều phiên',
    ]);
    expect(recommendationEvidenceRows({ knowledgePointId: 'ignored', confidenceScore: Number.NaN })).toEqual([]);
  });
});
