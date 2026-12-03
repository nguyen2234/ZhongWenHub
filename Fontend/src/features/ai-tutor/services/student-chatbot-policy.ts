import { matchPath } from 'react-router-dom';

/**
 * Floating tutor is an optional learning aid, not a global app control.
 * Keep this allowlist explicit so exams, submissions, account flows and other
 * roles never get an overlay by accident.
 */
export const STUDENT_CHATBOT_ROUTES = [
  '/dashboard',
  '/learning-path',
  '/lesson',
  '/lesson/:lessonId',
  '/vocabulary',
  '/grammar',
  '/practice',
  '/videos',
  '/videos/:videoId',
  '/progress',
  '/learning-results',
] as const;

export function isStudentChatbotVisible(
  pathname: string,
  isAuthenticated: boolean,
  role?: string | null,
  roles?: string[] | null,
): boolean {
  const isStudent = role?.toUpperCase() === 'STUDENT' || roles?.some((item) => item.toUpperCase() === 'STUDENT');
  if (!isAuthenticated || !isStudent) return false;
  if (pathname === '/lesson/focus' || matchPath({ path: '/lesson/:lessonId/focus', end: true }, pathname)) return false;
  return STUDENT_CHATBOT_ROUTES.some((route) => Boolean(matchPath({ path: route, end: true }, pathname)));
}
