import type { CompetencyProfile, SkillCompetency } from '../services/ai-learning-engine.service';
import { isCompetencyAssessed } from './CompetencyRadarChart';

const ASSESSMENT_TIER_LABELS: Record<string, string> = {
  NOT_ASSESSED: 'Chưa đánh giá',
  NOVICE: 'Mới bắt đầu',
  BEGINNER: 'Mới bắt đầu',
  EMERGING: 'Đang hình thành',
  DEVELOPING: 'Đang phát triển',
  COMPETENT: 'Thành thạo',
  PROFICIENT: 'Thành thạo',
  MASTERED: 'Vững vàng',
};

export function masteryTierLabel(tier: string): string {
  return ASSESSMENT_TIER_LABELS[tier] ?? tier.replaceAll('_', ' ').toLowerCase();
}

/** Converts server evidence facts into a short, safe explanation for learners. */
export function recommendationEvidenceRows(evidence: Record<string, unknown> | null | undefined): string[] {
  if (!evidence) return [];
  const readText = (key: string) => {
    const value = evidence[key];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  };
  const readNumber = (key: string) => {
    const value = evidence[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };

  const rows: string[] = [];
  const title = readText('titleVi');
  const skill = readText('skillCategory');
  const hskLevel = readNumber('hskLevel');
  if (title || skill || hskLevel !== null) {
    rows.push(`Kiến thức: ${title || 'chủ đề trong hồ sơ năng lực'}${skill ? ` · ${skill}` : ''}${hskLevel !== null ? ` · HSK ${hskLevel}` : ''}`);
  }

  const total = readNumber('totalAttempts');
  const incorrect = readNumber('incorrectAttempts');
  if (total !== null && incorrect !== null) rows.push(`Bằng chứng: sai ${incorrect}/${total} lượt`);

  const mastery = readNumber('masteryPercent');
  if (mastery !== null) rows.push(`Mức thành thạo ước tính: ${Math.round(mastery)}%`);
  const confidence = readNumber('confidenceScore');
  if (confidence !== null) rows.push(`Độ tin cậy: ${Math.round(confidence * 100)}%`);

  const status = readText('evidenceStatus');
  if (status) rows.push(`Trạng thái: ${status === 'CONFIRMED' ? 'được lặp lại qua nhiều phiên' : status === 'TENTATIVE' ? 'tạm thời, cần thêm bằng chứng' : 'chưa đủ bằng chứng'}`);
  return rows;
}

export function weakestAssessedSkill(profile: CompetencyProfile): SkillCompetency | null {
  return profile.macroSkills
    .filter(isCompetencyAssessed)
    .sort((a, b) => a.masteryPercent - b.masteryPercent)[0] ?? null;
}

const SAFE_RECOMMENDATION_PATHS = new Set([
  '/learning-path', '/lesson', '/vocabulary', '/grammar', '/practice',
  '/ai-exercises', '/ai-tutor', '/ai-live', '/ai-analytics', '/mock-exams',
  '/homework', '/classes', '/srs-review',
]);

/** Keep backend-provided recommendation navigation within known app routes. */
export function safeRecommendationDestination(raw: string): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  try {
    const url = new URL(raw, 'https://zhongwenhub.invalid');
    if (url.origin !== 'https://zhongwenhub.invalid' || url.hash || !SAFE_RECOMMENDATION_PATHS.has(url.pathname)) {
      const lessonMatch = url.pathname.match(/^\/lesson\/([\w-]{1,80})$/);
      if (url.origin !== 'https://zhongwenhub.invalid' || url.hash || !lessonMatch) return null;
      return `/lesson/${lessonMatch[1]}`;
    }
    if (url.pathname === '/srs-review') return '/vocabulary?mode=flashcard';
    const query = new URLSearchParams();
    if (url.pathname === '/learning-path') {
      if (url.searchParams.get('mode') === 'hsk') query.set('mode', 'hsk');
      const level = url.searchParams.get('level');
      if (level && /^[1-6]$/.test(level)) query.set('level', level);
    } else if (url.pathname === '/ai-exercises') {
      const level = url.searchParams.get('hsk');
      if (level && /^[1-9]$/.test(level)) query.set('hsk', level);
      const source = url.searchParams.get('source');
      if (source === 'WEAKNESS' || source === 'COMPETENCY') query.set('source', source);
    } else if (url.pathname === '/lesson') {
      const id = url.searchParams.get('id');
      if (id && /^[\w-]{1,80}$/.test(id)) query.set('id', id);
    } else if (url.pathname === '/vocabulary' && url.searchParams.get('mode') === 'flashcard') {
      query.set('mode', 'flashcard');
    }
    return `${url.pathname}${query.size ? `?${query.toString()}` : ''}`;
  } catch {
    return null;
  }
}

export function hasCompetencyAssessment(profile: CompetencyProfile): boolean {
  return profile.macroSkills.some(isCompetencyAssessed);
}
