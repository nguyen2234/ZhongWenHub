import { describe, expect, it } from 'bun:test';
import { matchRoutes } from 'react-router-dom';
import { legacyLessonFocusLocation, legacyLessonFocusRoutes } from '../app/router/legacy-lesson-focus';

describe('legacy lesson focus links', () => {
  const id = 'aaaaaaaa-1111-1111-1111-111111111111';
  const routes = [...legacyLessonFocusRoutes, { path: 'lesson/:lessonId' }];

  it('matches focus before the dynamic lesson ID and preserves the query', () => {
    const match = matchRoutes(routes, `/lesson/focus?id=${id}`);
    expect(match?.[0].route.path).toBe('lesson/focus');
    expect(legacyLessonFocusLocation(`?id=${id}`, '#reading')).toEqual({
      pathname: '/lesson', search: `?id=${id}`, hash: '#reading',
    });
  });

  it('redirects the path ID to the canonical query and preserves other parameters', () => {
    const match = matchRoutes(routes, `/lesson/${id}/focus`);
    expect(match?.[0].route.path).toBe('lesson/:lessonId/focus');
    expect(legacyLessonFocusLocation('?mode=review&id=old', '', id)).toEqual({
      pathname: '/lesson', search: `?mode=review&id=${id}`, hash: '',
    });
  });

  it('keeps normal lesson IDs and encodes query values safely', () => {
    expect(matchRoutes(routes, `/lesson/${id}`)?.[0].route.path).toBe('lesson/:lessonId');
    expect(legacyLessonFocusLocation('', '', 'a&b').search).toBe('?id=a%26b');
    expect(legacyLessonFocusLocation('', '').search).toBe('');
  });
});
