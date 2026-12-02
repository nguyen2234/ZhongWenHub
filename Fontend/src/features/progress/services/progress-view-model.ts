import type { DailyActivityRecord, HskCourseProgressDTO, StudentLearningState, WeakKnowledgeRecord } from '../../learning/types/learning-state.types';
import type { PracticeSessionHistoryItem } from '../../practice/services/practice-question-bank.service';
import type { ProgressHomeworkItem } from './student-progress.service';

export const STUDENT_PROGRESS_ROUTES = {
  learningPath: '/learning-path',
  vocabulary: '/vocabulary',
  practice: '/practice',
  homework: '/homework',
} as const;

export interface VocabularyProgressSummary {
  total: number;
  due: number;
  mastered: number;
  byStatus: Record<string, number>;
  masteryPercent: number | null;
}

export function calculatePercent(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((numerator / denominator) * 100)));
}

export function getCompletedLessonCount(state: StudentLearningState): number {
  return new Set(state.completedLessonIds ?? []).size;
}

export function summarizeVocabulary(state: StudentLearningState): VocabularyProgressSummary {
  const vocabulary = Object.values(state.userVocabStates ?? {});
  const byStatus: Record<string, number> = {};
  vocabulary.forEach((item) => {
    const status = (item.status || 'unknown').toLowerCase();
    byStatus[status] = (byStatus[status] ?? 0) + 1;
  });
  const mastered = byStatus.mastered ?? 0;
  return {
    total: vocabulary.length,
    due: vocabulary.filter((item) => item.isDueToday).length,
    mastered,
    byStatus,
    masteryPercent: calculatePercent(mastered, vocabulary.length),
  };
}

function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function getRecentActivities(history: Record<string, DailyActivityRecord>, limit = 14): DailyActivityRecord[] {
  return Object.values(history ?? {})
    .filter((item) => isDateOnly(item.date))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-limit);
}

export function formatDateOnly(date: string, locale = 'vi-VN'): string {
  if (!isDateOnly(date)) return date;
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, day, 12)));
}

export function getHskProgressRows(state: StudentLearningState): HskCourseProgressDTO[] {
  return [...(state.hskProgress ?? [])].sort((a, b) => a.hskLevel - b.hskLevel || a.title.localeCompare(b.title));
}

export function getHskProgressDisplay(course: HskCourseProgressDTO): { percent: number | null; activityLabel: string } {
  if (course.isComingSoon || course.totalLessons <= 0) {
    return { percent: null, activityLabel: 'Chưa mở nội dung' };
  }
  return {
    percent: Math.max(0, Math.min(100, Number(course.percent) || 0)),
    activityLabel: `${course.completedLessons}/${course.totalLessons} bài theo giáo trình · ${course.publishedLessons} đã xuất bản`,
  };
}

const homeworkStatusPriority: Record<string, number> = {
  GRADED: 4,
  SUBMITTED: 3,
  LATE: 3,
  GRADING: 3,
  IN_PROGRESS: 2,
  NOT_STARTED: 1,
};

export interface HomeworkProgressSummary {
  uniqueAssignments: number;
  gradedCount: number;
  averageBestScore: number | null;
  passedCount: number;
}

export function summarizeHomework(items: ProgressHomeworkItem[]): HomeworkProgressSummary {
  const byAssignment = new Map<string, ProgressHomeworkItem>();
  items.forEach((item) => {
    const existing = byAssignment.get(item.assignmentId);
    const currentPriority = homeworkStatusPriority[item.status.toUpperCase()] ?? 0;
    const existingPriority = existing ? homeworkStatusPriority[existing.status.toUpperCase()] ?? 0 : -1;
    if (!existing || currentPriority > existingPriority) byAssignment.set(item.assignmentId, item);
  });

  const unique = [...byAssignment.values()];
  const graded = unique.filter((item) => item.status.toUpperCase() === 'GRADED' && Number.isFinite(item.bestScore));
  return {
    uniqueAssignments: unique.length,
    gradedCount: graded.length,
    averageBestScore: graded.length
      ? Math.round(graded.reduce((sum, item) => sum + (item.bestScore ?? 0), 0) / graded.length)
      : null,
    passedCount: graded.filter((item) => item.isPassed === true).length,
  };
}

export function getOfficialPracticeSessions(sessions: PracticeSessionHistoryItem[]): PracticeSessionHistoryItem[] {
  return [...sessions]
    .filter((session) => Boolean(session.sessionId))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

export function getKnowledgeHighlights(records: WeakKnowledgeRecord[]): {
  strengths: WeakKnowledgeRecord[];
  needsPractice: WeakKnowledgeRecord[];
  insufficient: WeakKnowledgeRecord[];
} {
  return records.reduce((result, record) => {
    const level = record.masteryLevel.toUpperCase();
    if (level === 'MASTERED') result.strengths.push(record);
    else if (level === 'WEAK' || level === 'RECOVERING') result.needsPractice.push(record);
    else result.insufficient.push(record);
    return result;
  }, { strengths: [] as WeakKnowledgeRecord[], needsPractice: [] as WeakKnowledgeRecord[], insufficient: [] as WeakKnowledgeRecord[] });
}
