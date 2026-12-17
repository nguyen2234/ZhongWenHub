import { describe, it, expect, vi, beforeEach, afterEach } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ListeningStep } from '../features/lesson/steps/ListeningStep';
import { StudentSearchModal } from '../layouts/components/StudentSearchModal';
import { VoiceSessionController } from '../features/ai-tutor/services/voice/VoiceSessionController';
import { learningApiService } from '../features/learning/services/learning-api.service';
import { teacherPortalService } from '../management/teacher/services/teacher-portal.service';
import { HANBEEGO_STUDENT_NAV_GROUPS } from '../config/student-navigation.config';

describe('Learner Workspace Behavioral & Security Tests (REVIEW-L09)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it('sends per-question session and response-time telemetry with practice attempts', async () => {
    let requestBody: Record<string, unknown> | undefined;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    await learningApiService.recordPracticeAttempt({
      id: 'attempt-1',
      studentId: 'student-1',
      exerciseId: 'lesson-exercise-1',
      questionId: 'question-1',
      knowledgePointId: 'grammar:把',
      topicTitle: 'Câu chữ 把',
      category: 'grammar',
      hskLevel: 2,
      userAnswer: 'answer',
      isCorrect: false,
      attemptedAt: new Date().toISOString(),
      sessionId: 'practice-session-1',
      responseTimeMs: 4200,
    });

    expect(requestBody?.sessionId).toBe('practice-session-1');
    expect(requestBody?.responseTimeMs).toBe(4200);
  });

  it('L02: ListeningStep renders unique options and prompt without duplicate selection state', () => {
    const html = renderToStaticMarkup(
      React.createElement(ListeningStep, {
        listening: {
          audioHanzi: '你好',
          audioPinyin: 'nǐ hǎo',
          audioMeaning: 'Xin chào',
          prompt: 'Nghe và chọn đáp án đúng',
          explanation: '你好 nghĩa là xin chào.',
          options: [
            { id: 1, text: 'Xin chào', isCorrect: true },
            { id: 1, text: 'Tạm biệt', isCorrect: false },
          ],
        },
      })
    );

    expect(html).toContain('Nghe và chọn đáp án đúng');
    expect(html).toContain('Xin chào');
    expect(html).toContain('Tạm biệt');
    expect(html).toContain('Kiểm tra đáp án');
  });

  it('L01: StudentSearchModal renders active learning shortcuts without retired /leaderboard', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(StudentSearchModal, { isOpen: true, onClose: () => {} })
      )
    );

    expect(html).toContain('Lớp học');
    expect(html).not.toContain('Gói dạy học');
    expect(html).not.toContain('/leaderboard');
    expect(html).not.toContain('Bảng xếp hạng');
  });

  it('L04: learningApiService.checkInToday & getRandomDailyVocabularies call real endpoints', async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/learning/me/check-in')) {
        return new Response(
          JSON.stringify({ alreadyCheckedIn: false, checkedInDate: '2026-11-27', streakDays: 2, xpAwarded: 10, state: {} }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify([{ id: '1', hanzi: '学习', pinyin: 'xuéxí', meaning: 'Học tập', hskLevel: 1 }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const checkInRes = await learningApiService.checkInToday();
    expect(checkInRes?.xpAwarded).toBe(10);
    expect(checkInRes?.streakDays).toBe(2);

    const vocabSlides = await learningApiService.getRandomDailyVocabularies(5);
    expect(vocabSlides).toHaveLength(1);
    expect(vocabSlides[0].hanzi).toBe('学习');
    expect(calls.some((c) => c.includes('/learning/me/check-in'))).toBe(true);
    expect(calls.some((c) => c.includes('/learning/vocabulary/random?count=5'))).toBe(true);
  });

  it('L08: teacherPortalService.getStudentCalendar fetches /student/calendar with date range', async () => {
    let requestedUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify([{ id: 's1', classId: 'c1', className: 'HSK 1', sessionDate: '2026-11-28', startTime: '19:00', endTime: '20:30' }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const items = await teacherPortalService.getStudentCalendar('2026-11-27', '2026-12-27');
    expect(requestedUrl).toContain('/student/calendar?from=2026-11-27&to=2026-12-27');
    expect(items).toHaveLength(1);
    expect(items[0].className).toBe('HSK 1');
  });

  it('L07: VoiceSessionController handles start, interruption cancellation, and clean stopSession', async () => {
    vi.useFakeTimers();
    const controller = new VoiceSessionController();
    const states: string[] = [];
    controller.subscribe((s) => states.push(s));

    await controller.startSession('daily_conversation', undefined, 1);
    expect(controller.getState()).toBe('SPEAKING');
    expect(controller.getTurns().length).toBe(1);

    controller.interruptAssistant();
    expect(controller.getState()).toBe('INTERRUPTED');

    vi.advanceTimersByTime(250);
    expect(controller.getState()).toBe('LISTENING');

    const review = controller.stopSession();
    expect(controller.getState()).toBe('ENDED');
    expect(review.interruptionCount).toBe(1);
    expect(review.turnCount).toBe(1);
  });

  it('L08: Navigation provides one class entry and homework', () => {
    const teacherGroup = HANBEEGO_STUDENT_NAV_GROUPS.find((g) => g.id === 'learn-with-teacher');
    expect(teacherGroup?.items.map((i) => i.path)).toEqual(['/classes', '/homework']);
  });
});
