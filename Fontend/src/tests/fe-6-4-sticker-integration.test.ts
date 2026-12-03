// @ts-ignore
import { describe, expect, it } from 'bun:test';
import { STICKERS, STICKER_SIZES, STICKER_METADATA, type StickerName } from '../assets/stickers';

describe('FE-6.4: Sticker Integration & Visual Refinement', () => {
  it('should have all 20 authentic chibi stickers registered in STICKERS asset registry', () => {
    const keys = Object.keys(STICKERS) as StickerName[];
    expect(keys.length).toBe(20);

    const requiredKeys: StickerName[] = [
      'welcome',
      'learning',
      'vocabulary',
      'writing',
      'listening',
      'speaking',
      'aiTutor',
      'completion',
      'correct',
      'incorrect',
      'cheering',
      'thinking',
      'hint',
      'trophy',
      'streak',
      'review',
      'empty',
      'loading',
      'goodnight',
      'idea',
    ];

    requiredKeys.forEach((key) => {
      expect(STICKERS[key]).toBeDefined();
    });
  });

  it('should define standardized size scale tokens without exceeding 160px', () => {
    expect(STICKER_SIZES.xs).toBe(32);
    expect(STICKER_SIZES.sm).toBe(48);
    expect(STICKER_SIZES.md).toBe(72);
    expect(STICKER_SIZES.lg).toBe(104);
    expect(STICKER_SIZES.xl).toBe(136);

    Object.values(STICKER_SIZES).forEach((sizePx) => {
      expect(sizePx).toBeLessThanOrEqual(160);
      expect(sizePx).toBeGreaterThanOrEqual(24);
    });
  });

  it('should contain authentic Viet-Chinese mascot metadata in STICKER_METADATA registry', () => {
    expect(STICKER_METADATA.welcome.label).toContain('Xin chào');
    expect(STICKER_METADATA.aiTutor.label).toContain('trợ lý AI');
    expect(STICKER_METADATA.trophy.label).toContain('cúp');
    expect(STICKER_METADATA.streak.label).toContain('ngọn lửa');
    expect(STICKER_METADATA.empty.label).toContain('trang trống');
  });
});
