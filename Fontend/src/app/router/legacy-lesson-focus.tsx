import { Navigate, useLocation, useParams, type RouteObject } from 'react-router-dom';

export function legacyLessonFocusLocation(search: string, hash: string, pathLessonId?: string) {
  const query = new URLSearchParams(search);
  if (pathLessonId) query.set('id', pathLessonId);
  const serialized = query.toString();
  return { pathname: '/lesson', search: serialized ? `?${serialized}` : '', hash };
}

function LegacyLessonFocusRedirect() {
  const { search, hash } = useLocation();
  const { lessonId } = useParams<{ lessonId?: string }>();
  return <Navigate replace to={legacyLessonFocusLocation(search, hash, lessonId)} />;
}

export const legacyLessonFocusRoutes: RouteObject[] = [
  { path: 'lesson/focus', element: <LegacyLessonFocusRedirect /> },
  { path: 'lesson/:lessonId/focus', element: <LegacyLessonFocusRedirect /> },
];
