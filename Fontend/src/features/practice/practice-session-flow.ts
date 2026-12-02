import type { PracticeSessionResult, PracticeMode } from './types';
import type {
  BackendPracticeSubmitResult,
  PracticeQuestionItem,
  SubmitPracticeAnswerPayload,
} from './services/practice-question-bank.service';

export function collectPracticeAnswers(
  exercises: PracticeQuestionItem[],
  answersByQuestionId: Record<string, SubmitPracticeAnswerPayload>
): SubmitPracticeAnswerPayload[] {
  return exercises.map((exercise) => answersByQuestionId[String(exercise.id)] ?? {
    questionId: String(exercise.id),
    selectedOption: null,
  });
}

export function mapPracticeSubmitResult(
  response: BackendPracticeSubmitResult,
  session: { mode: PracticeMode; title: string; hskLevel: number }
): PracticeSessionResult {
  const wrongResults = response.questionResults.filter((result) => !result.isCorrect);
  const weakPointCounts = new Map<string, number>();
  wrongResults.forEach((result) => {
    const title = result.title || `Kỹ năng ${result.skill}`;
    weakPointCounts.set(title, (weakPointCounts.get(title) ?? 0) + 1);
  });

  return {
    sessionId: response.sessionId,
    mode: session.mode,
    skillTitle: session.title,
    hskLevel: session.hskLevel,
    totalQuestions: response.totalQuestions,
    correctAnswers: response.correctCount,
    accuracy: Math.round(response.accuracy),
    timeSpentSeconds: response.timeSpentSeconds,
    xpEarned: response.xpAwarded,
    weakPoints: Array.from(weakPointCounts, ([title, count]) => ({ title, count })),
    mistakeIds: wrongResults.map((result) => result.questionId),
  };
}

export async function submitPracticeSessionFlow(
  submit: (sessionId: string, answers: SubmitPracticeAnswerPayload[], timeSpentSeconds: number) => Promise<BackendPracticeSubmitResult>,
  session: { id: string; mode: PracticeMode; title: string; hskLevel: number },
  exercises: PracticeQuestionItem[],
  answersByQuestionId: Record<string, SubmitPracticeAnswerPayload>,
  timeSpentSeconds: number
): Promise<{ response: BackendPracticeSubmitResult; result: PracticeSessionResult }> {
  const response = await submit(session.id, collectPracticeAnswers(exercises, answersByQuestionId), timeSpentSeconds);
  return { response, result: mapPracticeSubmitResult(response, session) };
}
