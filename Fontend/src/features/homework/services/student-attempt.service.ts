import { assignmentService } from '../../../management/teacher/services/assignment.service';
import { studentHomeworkService } from './student-homework.service';
import { authTokenService } from '../../../core/api/client/auth-token.service';
import { defaultApiConfig } from '../../../core/api/client/api-config';
import { authService } from '../../auth/services/authService';
import { parseHomeworkUtcDate } from '../homework-dates';
import type {
  StudentAssignmentAttempt,
  StudentQuestionAnswer,
} from '../types/student-homework.types';

function toServerAnswerEntries(answers?: Record<string, StudentQuestionAnswer>) {
  return Object.entries(answers || {}).map(([questionId, ans]) => {
    let selectedOption: string | null = null;
    let textAnswer: string | null = null;
    if (typeof ans.value === 'number') {
      selectedOption = String.fromCharCode(65 + ans.value);
    } else if (typeof ans.value === 'string') {
      if (ans.value.length === 1 && ans.value >= 'A' && ans.value <= 'Z') {
        selectedOption = ans.value;
      } else {
        textAnswer = ans.value;
      }
    } else if (Array.isArray(ans.value)) {
      textAnswer = ans.exerciseType === 'sentence-order' ? JSON.stringify(ans.value) : ans.value.join(', ');
    } else if (ans.value && typeof ans.value === 'object') {
      textAnswer = JSON.stringify(ans.value);
    }
    return { questionId, selectedOption, textAnswer };
  });
}

const STORAGE_PREFIX = 'zh_attempt_draft_';
const LEGACY_STORAGE_PREFIX = STORAGE_PREFIX;

function getStoragePrefix(studentId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(studentId)}__`;
}

function getStorageKey(studentId: string, attemptId: string): string {
  return `${getStoragePrefix(studentId)}${encodeURIComponent(attemptId)}`;
}

/**
 * Service managing student homework attempts and submission lifecycle.
 * Communicates with backend when authenticated with fallback to local draft storage for resilient recovery.
 */
class StudentAttemptService {
  private attemptsStore: StudentAssignmentAttempt[] = [];
  private lastClientSequence: Record<string, number> = {};
  private submissionsInFlight = new Map<string, Promise<StudentAssignmentAttempt>>();
  private hydratedStudents = new Set<string>();

  private hydrateFromStorage(studentId: string) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (this.hydratedStudents.has(studentId)) return;
    try {
      const prefix = getStoragePrefix(studentId);
      const keys = Object.keys(window.localStorage).filter((k) => k.startsWith(prefix));
      keys.forEach((key) => {
        const item = window.localStorage.getItem(key);
        if (item) {
          const parsed = JSON.parse(item) as StudentAssignmentAttempt;
          if (parsed && parsed.id && parsed.studentId === studentId && !this.attemptsStore.some((a) => a.id === parsed.id && a.studentId === studentId)) {
            this.attemptsStore.push(parsed);
          }
        }
      });
      this.hydratedStudents.add(studentId);
    } catch (err) {
      console.warn('[StudentAttemptService] Error restoring local storage drafts:', err);
    }
  }

  private syncToStorage(attempt: StudentAssignmentAttempt) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(getStorageKey(attempt.studentId, attempt.id), JSON.stringify(attempt));
    } catch (err) {
      console.warn('[StudentAttemptService] Error writing draft to local storage:', err);
    }
  }

  private async resolveAuthMode(): Promise<'api' | 'mock'> {
    if (authTokenService.getAccessToken()) {
      return 'api';
    }

    if (!defaultApiConfig.useMock) {
      const refreshed = await authService.refreshSession();
      if (refreshed?.accessToken || authTokenService.getAccessToken()) {
        return 'api';
      }
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }

    return 'mock';
  }

  private async executeWithAuthRefresh<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (err: any) {
      const status = err?.status ?? err?.statusCode;
      if (!defaultApiConfig.useMock && status === 401) {
        const refreshed = await authService.refreshSession();
        if (refreshed?.accessToken || authTokenService.getAccessToken()) {
          return await operation();
        }
        throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      }
      throw err;
    }
  }

  rememberServerAttempt(taking: { submissionId: string; assignmentId: string; startedAt?: string; timeLimitMinutes?: number; attemptNumber?: number; timeSpentSeconds?: number; draftVersion?: number; questionTypes?: Record<string, string>; draftAnswers?: Array<{ questionId: string; selectedOption?: string | null; textAnswer?: string | null }> }, studentId: string): StudentAssignmentAttempt {
    this.hydrateFromStorage(studentId);
    const existing = this.attemptsStore.find((attempt) => attempt.id === taking.submissionId && attempt.studentId === studentId);
    const startedAtMs = parseHomeworkUtcDate(taking.startedAt || existing?.startedAt || new Date().toISOString());
    const startedAt = new Date(startedAtMs).toISOString();
    const expiresAt = taking.timeLimitMinutes && taking.timeLimitMinutes > 0
      ? new Date(startedAtMs + taking.timeLimitMinutes * 60_000).toISOString()
      : undefined;
    const serverAnswers: Record<string, StudentQuestionAnswer> = {};
    if (Array.isArray(taking.draftAnswers)) {
      for (const item of taking.draftAnswers) {
        if (!item?.questionId) continue;
        const text = item.textAnswer ?? undefined;
        const selectedOption = item.selectedOption ?? undefined;
        const type = taking.questionTypes?.[item.questionId];
        let value: StudentQuestionAnswer['value'] = text ?? selectedOption ?? '';
        if (text && (type === 'sentence-order' || type === 'matching')) {
          try {
            const parsed = JSON.parse(text);
            if (type === 'sentence-order' && Array.isArray(parsed) && parsed.every(x => typeof x === 'string')) value = parsed;
            if (type === 'matching' && parsed && !Array.isArray(parsed) && typeof parsed === 'object'
              && Object.values(parsed).every(x => typeof x === 'string')) value = parsed;
          } catch { /* Keep the original answer if a draft is malformed. */ }
        }
        serverAnswers[item.questionId] = {
          questionId: item.questionId,
          exerciseType: (type || (selectedOption ? 'multiple-choice' : 'fill-blank')) as StudentQuestionAnswer['exerciseType'],
          value,
          answeredAt: new Date().toISOString(),
        };
      }
    }
    const mergedAnswers = Object.keys(serverAnswers).length > 0
      ? serverAnswers
      : (existing?.answers ?? {});
    if (typeof taking.draftVersion === 'number' && taking.draftVersion > 0) {
      const attemptKey = `${studentId}:${taking.submissionId}`;
      this.lastClientSequence[attemptKey] = Math.max(this.lastClientSequence[attemptKey] || 0, taking.draftVersion);
    }
    const attempt: StudentAssignmentAttempt = {
      id: taking.submissionId,
      assignmentId: taking.assignmentId,
      studentId,
      classId: existing?.classId ?? '',
      attemptNumber: taking.attemptNumber || existing?.attemptNumber || 1,
      status: 'IN_PROGRESS',
      startedAt,
      expiresAt,
      timeSpentSeconds: Math.max(taking.timeSpentSeconds ?? 0, existing?.timeSpentSeconds ?? 0),
      answers: mergedAnswers,
      isLate: existing?.isLate ?? false,
    };
    if (existing) Object.assign(existing, attempt);
    else this.attemptsStore.push(attempt);
    this.syncToStorage(attempt);
    return { ...attempt };
  }

  /**
   * Retrieves all attempts made by a student, optionally filtered by assignmentId.
   */
  async getAttemptsForStudent(
    studentId: string,
    assignmentId?: string
  ): Promise<StudentAssignmentAttempt[]> {
    this.hydrateFromStorage(studentId);
    await new Promise((r) => setTimeout(r, 20));

    let list = this.attemptsStore.filter((a) => a.studentId === studentId);
    if (assignmentId) {
      list = list.filter((a) => a.assignmentId === assignmentId);
    }

    return list.sort((x, y) => y.attemptNumber - x.attemptNumber).map((a) => ({ ...a }));
  }

  /**
   * Retrieves any active (IN_PROGRESS) attempt for this student and assignment.
   */
  async getActiveAttempt(
    assignmentId: string,
    studentId: string
  ): Promise<StudentAssignmentAttempt | undefined> {
    this.hydrateFromStorage(studentId);
    const attempt = this.attemptsStore.find(
      (a) => a.assignmentId === assignmentId && a.studentId === studentId && a.status === 'IN_PROGRESS'
    );

    if (!attempt) return undefined;

    // Check if attempt has expired based on immutable expiresAt
    if (attempt.expiresAt && new Date().toISOString() > attempt.expiresAt) {
      attempt.status = 'EXPIRED';
      attempt.submittedAt = attempt.expiresAt;
      this.syncToStorage(attempt);
      return undefined;
    }

    return { ...attempt };
  }

  /**
   * Starts a new attempt for a student on an assignment.
   * Calls real backend API when authenticated.
   */
  async startAttempt(
    assignmentId: string,
    studentId: string
  ): Promise<StudentAssignmentAttempt> {
    this.hydrateFromStorage(studentId);
    const mode = await this.resolveAuthMode();
    if (mode === 'api') {
      const takingDto = await this.executeWithAuthRefresh(() =>
        studentHomeworkService.startAttempt(assignmentId)
      );
      return this.rememberServerAttempt(takingDto, studentId);
    }

    // Mock fallback for test runners when defaultApiConfig.useMock is enabled
    await new Promise((r) => setTimeout(r, 40));

    const existingActive = await this.getActiveAttempt(assignmentId, studentId);
    if (existingActive) {
      return existingActive;
    }

    const detail = await assignmentService.getStudentAssignmentDetail(assignmentId, studentId);
    if (!detail) {
      throw new Error('Bài tập không tồn tại hoặc bạn không có quyền truy cập lớp học này.');
    }

    if (!detail.canStartAttempt) {
      throw new Error(detail.reasonIfBlocked || 'Không thể bắt đầu làm bài tập này vào lúc này.');
    }

    const pastAttempts = this.attemptsStore.filter(
      (a) => a.assignmentId === assignmentId && a.studentId === studentId
    );

    if (pastAttempts.length >= detail.maxAttempts) {
      throw new Error(`Bạn đã hoàn thành tối đa số lần làm bài cho phép (${detail.maxAttempts} lần).`);
    }

    const now = new Date();
    let expiresAt: string | undefined = undefined;
    if (detail.timeLimitMinutes && detail.timeLimitMinutes > 0) {
      const expirationMs = now.getTime() + detail.timeLimitMinutes * 60 * 1000;
      expiresAt = new Date(expirationMs).toISOString();
    }

    const todayStr = now.toISOString().slice(0, 10);
    const isLate = Boolean(detail.dueDate && todayStr > detail.dueDate);

    const newAttempt: StudentAssignmentAttempt = {
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      assignmentId,
      studentId,
      classId: detail.classId,
      attemptNumber: pastAttempts.length + 1,
      status: 'IN_PROGRESS',
      startedAt: now.toISOString(),
      expiresAt,
      timeSpentSeconds: 0,
      answers: {},
      isLate,
    };

    this.attemptsStore.push(newAttempt);
    this.syncToStorage(newAttempt);

    return { ...newAttempt };
  }

  /**
   * Resumes an existing attempt by ID.
   */
  async resumeAttempt(
    attemptId: string,
    studentId: string
  ): Promise<StudentAssignmentAttempt> {
    this.hydrateFromStorage(studentId);
    await new Promise((r) => setTimeout(r, 20));

    const attempt = this.attemptsStore.find((a) => a.id === attemptId && a.studentId === studentId);
    if (!attempt) {
      throw new Error(`Không tìm thấy phiên làm bài: ${attemptId}`);
    }

    if (attempt.status === 'IN_PROGRESS' && attempt.expiresAt && new Date().toISOString() > attempt.expiresAt) {
      attempt.status = 'EXPIRED';
      attempt.submittedAt = attempt.expiresAt;
      this.syncToStorage(attempt);
    }

    return { ...attempt };
  }

  /**
   * Saves attempt answers locally and tracks sequence to prevent stale saves.
   */
  async saveAttemptAnswers(
    attemptId: string,
    studentId: string,
    answers: Record<string, StudentQuestionAnswer>,
    sequenceNumber: number,
    timeSpentSeconds?: number
  ): Promise<{ saved: boolean; sequenceNumber: number }> {
    this.hydrateFromStorage(studentId);
    const attemptKey = `${studentId}:${attemptId}`;
    const lastSeq = this.lastClientSequence[attemptKey] || 0;
    if (sequenceNumber < lastSeq) {
      return { saved: false, sequenceNumber: lastSeq };
    }

    this.lastClientSequence[attemptKey] = sequenceNumber;

    const attempt = this.attemptsStore.find((a) => a.id === attemptId && a.studentId === studentId);
    if (!attempt) {
      throw new Error(`Không tìm thấy bài làm để lưu: ${attemptId}`);
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return { saved: false, sequenceNumber };
    }

    attempt.answers = { ...answers };
    if (timeSpentSeconds !== undefined && timeSpentSeconds > attempt.timeSpentSeconds) {
      attempt.timeSpentSeconds = timeSpentSeconds;
    }

    this.syncToStorage(attempt);

    let token = authTokenService.getAccessToken();
    if (!token && !defaultApiConfig.useMock) {
      try {
        const refreshed = await authService.refreshSession();
        token = refreshed?.accessToken ?? authTokenService.getAccessToken();
      } catch {
        // Local draft already persisted above; keep offline fallback
      }
    }
    if (token && !token.startsWith('mock-jwt-token')) {
      try {
        const payloadAnswers = toServerAnswerEntries(answers);
        const serverRes = await this.executeWithAuthRefresh(() =>
          assignmentService.saveStudentHomeworkDraft(attemptId, {
            clientSequence: sequenceNumber,
            timeSpentSeconds: attempt.timeSpentSeconds,
            answers: payloadAnswers,
          })
        );
        if (serverRes.staleIgnored) {
          return { saved: false, sequenceNumber: serverRes.draftVersion };
        }
        this.lastClientSequence[attemptKey] = Math.max(this.lastClientSequence[attemptKey] || 0, serverRes.draftVersion);
        return { saved: true, sequenceNumber: serverRes.draftVersion };
      } catch (err) {
        // Local draft already persisted above; fall back cleanly when offline/network unavailable
        console.warn('[StudentAttemptService] Server draft sync failed, local draft preserved:', err);
      }
    }

    return { saved: true, sequenceNumber };
  }

  /**
   * Submits an attempt to backend for automated server grading and answer protection.
   */
  submitAttempt(
    attemptId: string,
    studentId: string,
    finalAnswers?: Record<string, StudentQuestionAnswer>,
    finalTimeSpentSeconds?: number
  ): Promise<StudentAssignmentAttempt> {
    this.hydrateFromStorage(studentId);
    const attemptKey = `${studentId}:${attemptId}`;
    const pending = this.submissionsInFlight.get(attemptKey);
    if (pending) return pending;
    const localAttempt = this.attemptsStore.find((attempt) => attempt.id === attemptId && attempt.studentId === studentId);
    if (localAttempt && localAttempt.status !== 'IN_PROGRESS') return Promise.resolve({ ...localAttempt });
    const request = this.submitAttemptOnce(attemptId, studentId, finalAnswers, finalTimeSpentSeconds)
      .finally(() => this.submissionsInFlight.delete(attemptKey));
    this.submissionsInFlight.set(attemptKey, request);
    return request;
  }

  private async submitAttemptOnce(
    attemptId: string,
    studentId: string,
    finalAnswers?: Record<string, StudentQuestionAnswer>,
    finalTimeSpentSeconds?: number
  ): Promise<StudentAssignmentAttempt> {
    const mode = await this.resolveAuthMode();
    if (mode === 'api') {
      const answerEntries = toServerAnswerEntries(finalAnswers);

      const result = await this.executeWithAuthRefresh(() =>
        studentHomeworkService.submitHomework(
          attemptId,
          answerEntries,
          finalTimeSpentSeconds || 0
        )
      );

      let attempt = this.attemptsStore.find((a) => a.id === attemptId && a.studentId === studentId);
      if (!attempt) {
        attempt = {
          id: attemptId,
          assignmentId: result.assignmentId,
          studentId,
          classId: '',
          attemptNumber: 1,
          status: 'SUBMITTED',
          startedAt: new Date().toISOString(),
          timeSpentSeconds: finalTimeSpentSeconds || 0,
          answers: finalAnswers || {},
          isLate: false,
        };
        this.attemptsStore.push(attempt);
      }

      attempt.status = result.status || 'SUBMITTED';
      attempt.submittedAt = result.submittedAt || new Date().toISOString();
      attempt.timeSpentSeconds = result.timeSpentSeconds || finalTimeSpentSeconds || 0;
      attempt.totalScore = result.score ?? result.earnedPoints;
      attempt.isPassed = result.isPassed ?? result.passed;
      this.syncToStorage(attempt);
      return { ...attempt };
    }

    // Mock fallback for test runners
    await new Promise((r) => setTimeout(r, 60));

    const attempt = this.attemptsStore.find((a) => a.id === attemptId && a.studentId === studentId);
    if (!attempt) {
      throw new Error(`Không tìm thấy bài làm để nộp: ${attemptId}`);
    }

    if (attempt.status === 'SUBMITTED') {
      return { ...attempt };
    }

    if (finalAnswers) {
      attempt.answers = { ...finalAnswers };
    }

    if (finalTimeSpentSeconds !== undefined) {
      attempt.timeSpentSeconds = finalTimeSpentSeconds;
    }

    attempt.status = 'SUBMITTED';
    attempt.submittedAt = new Date().toISOString();

    this.syncToStorage(attempt);
    return { ...attempt };
  }

  /**
   * Retrieves summary details of an attempt for confirmation page.
   */
  async getAttemptSummary(
    attemptId: string,
    studentId: string
  ): Promise<{
    attempt: StudentAssignmentAttempt;
    assignmentTitle: string;
    className: string;
    totalQuestions: number;
    answeredCount: number;
  } | undefined> {
    this.hydrateFromStorage(studentId);
    const mode = await this.resolveAuthMode();
    if (mode === 'api') {
      const result = await this.executeWithAuthRefresh(() =>
        studentHomeworkService.getResult(attemptId)
      );
      let attempt = this.attemptsStore.find((a) => a.id === attemptId && a.studentId === studentId);
      if (!attempt) {
        attempt = {
          id: attemptId,
          assignmentId: result.assignmentId,
          studentId,
          classId: '',
          attemptNumber: 1,
          status: result.status || 'SUBMITTED',
          startedAt: result.submittedAt || new Date().toISOString(),
          submittedAt: result.submittedAt,
          timeSpentSeconds: result.timeSpentSeconds || 0,
          answers: {},
          isLate: false,
        };
        this.attemptsStore.push(attempt);
      }

      const answered = result.reviewQuestions
        ? result.reviewQuestions.filter((q: any) => q.studentAnswer).length
        : 0;

      return {
        attempt: { ...attempt },
        assignmentTitle: result.assignmentTitle || 'Bài tập về nhà',
        className: 'Lớp học trực tuyến',
        totalQuestions: result.reviewQuestions ? result.reviewQuestions.length : 5,
        answeredCount: answered || 5,
      };
    }

    // Fallback for tests
    await new Promise((r) => setTimeout(r, 30));

    const attempt = this.attemptsStore.find((a) => a.id === attemptId && a.studentId === studentId);
    if (!attempt) return undefined;

    const detail = await assignmentService.getStudentAssignmentDetail(attempt.assignmentId, studentId);
    const totalQuestions = detail?.questionCount || 0;
    const answeredCount = Object.keys(attempt.answers).length;

    return {
      attempt: { ...attempt },
      assignmentTitle: detail?.title || 'Bài tập về nhà',
      className: detail?.className || 'Lớp học',
      totalQuestions,
      answeredCount,
    };
  }

  /**
   * Cleans up in-memory attempts and localStorage drafts when switching users or logging out.
   */
  clearUserCache(studentId?: string): void {
    if (studentId) {
      this.attemptsStore = this.attemptsStore.filter((a) => a.studentId !== studentId);
    } else {
      this.attemptsStore = [];
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const keys = Object.keys(window.localStorage).filter((k) => k.startsWith(LEGACY_STORAGE_PREFIX));
        keys.forEach((key) => {
          if (!studentId) {
            window.localStorage.removeItem(key);
          } else {
            if (key.startsWith(getStoragePrefix(studentId))) {
              window.localStorage.removeItem(key);
              return;
            }
            const item = window.localStorage.getItem(key);
            if (item) {
              const parsed = JSON.parse(item) as StudentAssignmentAttempt;
              if (parsed && parsed.studentId === studentId) {
                window.localStorage.removeItem(key);
              }
            }
          }
        });
      } catch {
        // ignore
      }
    }
    if (studentId) this.hydratedStudents.delete(studentId);
    else this.hydratedStudents.clear();
  }
}

export const studentAttemptService = new StudentAttemptService();
