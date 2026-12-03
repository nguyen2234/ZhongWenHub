// @ts-ignore
import { describe, expect, it } from 'bun:test';
import { hskTextbookService } from '../features/lesson/services/hsk-textbook.service';
import { findLessonMetadata } from '../features/learning/data/curriculumData';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('FE-6 & FE-6.1: HSK Digital Textbook & Sticky Scroll-Spy', () => {
  it('should load authentic textbook content for les-hsk1-1 (HSK 1 Lesson 1)', async () => {
    const lesson = await hskTextbookService.getTextbookLesson('les-hsk1-1');
    expect(lesson).not.toBeNull();
    if (!lesson) return;

    // Check metadata mapping
    expect(lesson.lessonId).toBe('les-hsk1-1');
    expect(lesson.hskLevel).toBe(1);
    expect(lesson.titleVi).toContain('Xin chào');
    expect(lesson.titleZh).toContain('你好');
    expect(lesson.pinyin).toContain('Nǐ hǎo');

    // Check vocabulary count and fields
    expect(lesson.vocabularies.length).toBeGreaterThanOrEqual(1);
    const firstVocab = lesson.vocabularies[0];
    expect(firstVocab.hanzi).toBeDefined();
    expect(firstVocab.pinyin).toBeDefined();
    expect(firstVocab.meaning).toBeDefined();

    // Check grammar points
    expect(lesson.grammars.length).toBeGreaterThanOrEqual(1);
    const firstGrammar = lesson.grammars[0];
    expect(firstGrammar.title).toBeDefined();
    expect(firstGrammar.structure).toBeDefined();
    expect(firstGrammar.explanation).toBeDefined();

    // Check dialogue
    expect(lesson.dialogue).toBeDefined();
    expect(lesson.dialogue.lines.length).toBeGreaterThanOrEqual(2);
    expect(lesson.dialogue.speakers.length).toBeGreaterThanOrEqual(2);
  });

  it('should load authentic textbook content for les-1 (HSK 2 Lesson 1)', async () => {
    const lesson = await hskTextbookService.getTextbookLesson('les-1');
    expect(lesson).not.toBeNull();
    if (!lesson) return;

    expect(lesson.lessonId).toBe('les-1');
    expect(lesson.hskLevel).toBe(2);
    expect(lesson.vocabularies.length).toBeGreaterThanOrEqual(1);
  });

  it('rejects an unknown lesson key instead of showing a different lesson fixture', async () => {
    await expect(hskTextbookService.getTextbookLesson('unknown-id-xyz')).rejects.toThrow('Không tìm thấy mã bài học');
  });

  it('builds the reading outline from loaded content and supports responsive navigation', () => {
    const page = readFileSync(join(import.meta.dir, '../features/lesson/pages/HskTextbookLessonPage.tsx'), 'utf8');
    const styles = readFileSync(join(import.meta.dir, '../features/lesson/pages/student-lesson-studio.css'), 'utf8');
    expect(page).toContain('const sections = useMemo');
    expect(page).toContain('data?.vocabularies.length');
    expect(page).toContain('data?.grammars.length');
    expect(page).toContain('data?.dialogue.lines.length');
    expect(page).toContain('aria-current={activeSection === section.id ? \'location\' : undefined}');
    expect(styles).toContain('@media (max-width:1050px)');
    expect(styles).toContain('@media (max-width:640px)');
  });

  it('should get correct next and previous lesson navigation in curriculum order', () => {
    const next1 = hskTextbookService.getNextLessonId('les-hsk1-1');
    expect(next1).toBe(findLessonMetadata('les-hsk1-2')?.dbId || 'les-hsk1-2');

    const prev2 = hskTextbookService.getPrevLessonId('les-hsk1-2');
    expect(prev2).toBe(findLessonMetadata('les-hsk1-1')?.dbId || 'les-hsk1-1');

    const prev1 = hskTextbookService.getPrevLessonId('les-hsk1-1');
    expect(prev1).toBeNull();
  });

  it('aligns HSK 1 L01-L15 curriculum metadata with canonical HSK 2.0 lessons and DB GUIDs', async () => {
    const l5 = await hskTextbookService.getTextbookLesson('les-hsk1-5');
    expect(l5.titleZh).toContain('我想喝茶');
    expect(l5.playerLessonData).toBeDefined();

    const l8 = await hskTextbookService.getTextbookLesson('les-hsk1-8');
    expect(l8.titleZh).toContain('明天天气怎么样');

    const l15 = await hskTextbookService.getTextbookLesson('les-hsk1-15');
    expect(l15.titleZh).toContain('我是坐飞机来的');
  });
});
