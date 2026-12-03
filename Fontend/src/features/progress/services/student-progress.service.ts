import { httpClient } from '../../../core/api/client/http-client';
import { practiceQuestionBankService, type PracticeSessionHistoryItem } from '../../practice/services/practice-question-bank.service';
import type { StudentLearningState } from '../../learning/types/learning-state.types';
import type {
  LearningGoal,
  PersonalizedLearningPath,
  PersonalizedLearningProgress,
} from '../../learning-path/services/learning-path.service';

export interface ProgressHomeworkItem {
  assignmentId: string;
  title: string;
  className: string;
  status: string;
  bestScore?: number | null;
  maxScore: number;
  isPassed?: boolean | null;
  lastSubmissionId?: string | null;
  dueDate?: string | null;
}

export type ProgressResource<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: string };

export interface StudentProgressSources {
  learning: ProgressResource<StudentLearningState>;
  pathProgress: ProgressResource<PersonalizedLearningProgress>;
  currentPath: ProgressResource<PersonalizedLearningPath | null>;
  goal: ProgressResource<LearningGoal>;
  practiceHistory: ProgressResource<PracticeSessionHistoryItem[]>;
  homework: ProgressResource<ProgressHomeworkItem[]>;
}

export type SettledResource<T> = Exclude<ProgressResource<T>, { status: 'loading' }>;

async function loadSource<T>(request: () => Promise<T>): Promise<SettledResource<T>> {
  try {
    return { status: 'success', data: await request() };
  } catch (error) {
    return {
      status: 'error',
      error: error instanceof Error ? error.message : 'Không thể tải dữ liệu tiến độ.',
    };
  }
}

function requireObject<T>(value: unknown, label: string, requiredKeys: string[]): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Dữ liệu ${label} không đúng định dạng.`);
  const record = value as Record<string, unknown>;
  if (requiredKeys.some((key) => !(key in record))) throw new Error(`Dữ liệu ${label} chưa đầy đủ.`);
  return value as T;
}

function requireArray<T>(value: unknown, label: string): T[] {
  if (!Array.isArray(value)) throw new Error(`Dữ liệu ${label} không đúng định dạng.`);
  return value as T[];
}

export function loadStudentProgressSources(): Promise<{
  learning: SettledResource<StudentLearningState>;
  pathProgress: SettledResource<PersonalizedLearningProgress>;
  currentPath: SettledResource<PersonalizedLearningPath | null>;
  goal: SettledResource<LearningGoal>;
  practiceHistory: SettledResource<PracticeSessionHistoryItem[]>;
  homework: SettledResource<ProgressHomeworkItem[]>;
}> {
  return Promise.all([
    loadSource(async () => {
      const state = requireObject<StudentLearningState>(await httpClient.get<unknown>('/learning/me'), 'tiến độ học tập', ['studentId', 'completedLessonIds', 'userVocabStates', 'weakKnowledgePoints', 'dailyActivityHistory', 'xpTotal', 'streakDays']);
      if (!Array.isArray(state.completedLessonIds) || !Array.isArray(state.weakKnowledgePoints) || !state.userVocabStates || !state.dailyActivityHistory || Array.isArray(state.dailyActivityHistory)) {
        throw new Error('Dữ liệu tiến độ học tập chưa đầy đủ.');
      }
      if (state.hskProgress !== undefined && (!Array.isArray(state.hskProgress) || state.hskProgress.some((course) => !Number.isFinite(course.totalLessons) || !Number.isFinite(course.publishedLessons) || !Number.isFinite(course.completedLessons) || !Number.isFinite(course.percent)))) {
        throw new Error('Dữ liệu tiến độ HSK không đúng định dạng.');
      }
      return state;
    }),
    loadSource(async () => {
      const data = requireObject<PersonalizedLearningProgress>(await httpClient.get<unknown>('/learning-path/progress'), 'tiến độ lộ trình', ['pathProgressPercent', 'totalMilestones', 'completedMilestones', 'totalXp']);
      if (![data.pathProgressPercent, data.totalMilestones, data.completedMilestones].every(Number.isFinite)) throw new Error('Dữ liệu tiến độ lộ trình chưa đầy đủ.');
      return data;
    }),
    loadSource(async () => {
      const data = await httpClient.get<unknown>('/learning-path/current');
      if (data == null) return null;
      return requireObject<PersonalizedLearningPath>(data, 'lộ trình hiện tại', ['id', 'title', 'status', 'totalLessonsCount', 'completedLessonsCount', 'overallProgressPercent']);
    }),
    loadSource(async () => {
      const data = requireObject<LearningGoal>(await httpClient.get<unknown>('/learning-path/goals'), 'mục tiêu học tập', ['targetHskLevel', 'dailyStudyMinutes', 'studyDaysPerWeek', 'updatedAt']);
      if (![data.targetHskLevel, data.dailyStudyMinutes, data.studyDaysPerWeek].every(Number.isFinite)) throw new Error('Dữ liệu mục tiêu học tập chưa đầy đủ.');
      return data;
    }),
    loadSource(async () => requireArray<PracticeSessionHistoryItem>(await practiceQuestionBankService.getPracticeHistory(10), 'lịch sử luyện tập')),
    loadSource(async () => requireArray<ProgressHomeworkItem>(await httpClient.get<unknown>('/student/homework'), 'bài tập được giao')),
  ]).then(([learning, pathProgress, currentPath, goal, practiceHistory, homework]) => ({
    learning,
    pathProgress,
    currentPath,
    goal,
    practiceHistory,
    homework,
  }));
}

export function initialProgressSources(): StudentProgressSources {
  return {
    learning: { status: 'loading' },
    pathProgress: { status: 'loading' },
    currentPath: { status: 'loading' },
    goal: { status: 'loading' },
    practiceHistory: { status: 'loading' },
    homework: { status: 'loading' },
  };
}
