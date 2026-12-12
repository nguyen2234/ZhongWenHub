import { describe, expect, it } from 'vitest';
import { isSubtitleActive, parseSubtitleImport, subtitleSeekSeconds } from '../features/videos/services/subtitle-time';

describe('millisecond subtitle timing', () => {
  it('preserves fractional-second boundaries at 1ms precision', () => {
    expect(isSubtitleActive(1250, 2375, 1.249)).toBe(false);
    expect(isSubtitleActive(1250, 2375, 1.25)).toBe(true);
    expect(isSubtitleActive(1250, 2375, 2.374)).toBe(true);
    expect(isSubtitleActive(1250, 2375, 2.375)).toBe(false);
    expect(subtitleSeekSeconds(1250)).toBe(1.25);
  });

  it('imports millisecond values without losing precision and rejects seconds-shaped input', () => {
    expect(parseSubtitleImport('[{"startMs":1250,"endMs":2375,"chineseText":"你好"}]')[0]).toMatchObject({ startMs: 1250, endMs: 2375, order: 0 });
    expect(() => parseSubtitleImport('[{"startMs":1.25,"endMs":2.375,"chineseText":"你好"}]')).toThrow();
  });
});
