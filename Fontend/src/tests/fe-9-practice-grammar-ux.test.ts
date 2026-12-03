// @ts-ignore
import { describe, it, expect } from 'bun:test';
import { evaluateGrammarAnswer, mapGrammarPointDto } from '../features/grammar/services/grammar.service';
import {
  SKILL_ITEMS,
  PRACTICE_EXERCISE_POOL,
  MOCK_RECOMMENDATION,
  MOCK_MISTAKE_RECORDS,
} from '../features/practice/data/mockPracticeData';

describe('FE-9: Practice & Grammar UX Redesign Suite', () => {
  describe('1. Practice Center Architecture & Metadata Integrity', () => {
    it('should define exactly 6 core language practice skills', () => {
      expect(SKILL_ITEMS.length).toBe(6);
      const skillIds = SKILL_ITEMS.map((s) => s.id);
      expect(skillIds).toEqual([
        'vocabulary',
        'grammar',
        'listening',
        'reading',
        'sentence',
        'comprehensive',
      ]);
    });

    it('should maintain bilingual titles for all skill cards', () => {
      SKILL_ITEMS.forEach((skill) => {
        expect(skill.chinese.length).toBeGreaterThan(0);
        expect(skill.vietnamese.length).toBeGreaterThan(0);
        expect(skill.totalExercises).toBeGreaterThan(0);
      });
    });

    it('should provide complete metadata for recommended practice', () => {
      expect(MOCK_RECOMMENDATION.hskLevel).toBe(2);
      expect(MOCK_RECOMMENDATION.skill).toBe('grammar');
      expect(MOCK_RECOMMENDATION.estimatedMinutes).toBeGreaterThan(0);
      expect(MOCK_RECOMMENDATION.xpReward).toBeGreaterThan(0);
      expect(MOCK_RECOMMENDATION.exerciseIds.length).toBeGreaterThan(0);
    });

    it('should strictly filter exercise pool by metadata without fake level substitution', () => {
      const pool = Object.values(PRACTICE_EXERCISE_POOL);
      const hsk1Exercises = pool.filter((ex) => ex.hskLevel === 1);
      const hsk2Exercises = pool.filter((ex) => ex.hskLevel === 2);
      const hsk4Exercises = pool.filter((ex) => ex.hskLevel === 4);

      expect(hsk1Exercises.length).toBe(2);
      expect(hsk2Exercises.length).toBe(13);
      // HSK 4 has 0 exercises in mock pool; system must report 0 and not substitute HSK 2 questions
      expect(hsk4Exercises.length).toBe(0);
    });

    it('should track mistake records categorized by skill', () => {
      expect(MOCK_MISTAKE_RECORDS.length).toBeGreaterThan(0);
      const grammarMistakes = MOCK_MISTAKE_RECORDS.filter((m) => m.skill === 'grammar');
      const vocabMistakes = MOCK_MISTAKE_RECORDS.filter((m) => m.skill === 'vocabulary');
      expect(grammarMistakes.length).toBeGreaterThan(0);
      expect(vocabMistakes.length).toBeGreaterThan(0);
    });
  });

  describe('2. Grammar published API mapping and practice', () => {
    const apiGrammar = {
      id: '24d80250-2809-4b24-8a55-1b0e53b8cd31', code: 'G-HSK1-01', title: 'Câu phán đoán với 是',
      pinyinTitle: 'shì zì jù', hskLevel: 1, category: 'câu chữ', structureFormula: 'Chủ ngữ + 是 + Danh từ',
      explanation: 'Dùng để xác định danh tính hoặc phân loại.', difficulty: 'Dễ',
      examplesJson: '[{"zh":"我是学生。","pinyin":"Wǒ shì xuésheng.","meaningVi":"Tôi là học sinh."}]',
      practiceJson: '{"prompt":"Viết câu: Tôi là học sinh.","standardAnswer":"我是学生。","acceptableAnswers":["我是学生"]}', lessonId: 'f39dfd72-674a-407e-8cc7-5dcf9f33a9b0',
    };

    it('maps published grammar DTO fields and JSON payloads into the reader model', () => {
      expect(mapGrammarPointDto(apiGrammar)).toMatchObject({
        id: apiGrammar.id, code: apiGrammar.code, hskLevel: 1, category: 'câu chữ',
        structure: 'Chủ ngữ + 是 + Danh từ', lessonId: apiGrammar.lessonId,
        examples: [{ chinese: '我是学生。', pinyin: 'Wǒ shì xuésheng.', vietnamese: 'Tôi là học sinh.' }],
        practice: { prompt: 'Viết câu: Tôi là học sinh.', standardAnswer: '我是学生。', acceptableAnswers: ['我是学生'] },
      });
    });

    it('does not expose malformed or answerless practice as an available exercise', () => {
      expect(mapGrammarPointDto({ ...apiGrammar, practiceJson: '{broken' }).practice).toBeUndefined();
      expect(mapGrammarPointDto({ ...apiGrammar, practiceJson: '{"prompt":"Hoàn thành câu"}' }).practice).toBeUndefined();
    });

    it('checks actual standard and accepted answers after punctuation normalization', () => {
      const point = mapGrammarPointDto(apiGrammar);
      expect(evaluateGrammarAnswer('我 是 学生', point.practice!)).toBe(true);
      expect(evaluateGrammarAnswer('我是老师', point.practice!)).toBe(false);
      expect(evaluateGrammarAnswer('', point.practice!)).toBe(false);
    });
  });

  describe('3. Practice Center Architecture & Metadata Integrity', () => {
    it('should define exactly 6 core language practice skills', () => {
      expect(SKILL_ITEMS.length).toBe(6);
      const skillIds = SKILL_ITEMS.map((s) => s.id);
      expect(skillIds).toEqual(['vocabulary', 'grammar', 'listening', 'reading', 'sentence', 'comprehensive']);
    });

    it('should maintain bilingual titles for all skill cards', () => {
      SKILL_ITEMS.forEach((skill) => {
        expect(skill.chinese.length).toBeGreaterThan(0);
        expect(skill.vietnamese.length).toBeGreaterThan(0);
        expect(skill.totalExercises).toBeGreaterThan(0);
      });
    });

    it('should provide complete metadata for recommended practice', () => {
      expect(MOCK_RECOMMENDATION.hskLevel).toBe(2);
      expect(MOCK_RECOMMENDATION.skill).toBe('grammar');
      expect(MOCK_RECOMMENDATION.estimatedMinutes).toBeGreaterThan(0);
      expect(MOCK_RECOMMENDATION.xpReward).toBeGreaterThan(0);
      expect(MOCK_RECOMMENDATION.exerciseIds.length).toBeGreaterThan(0);
    });

    it('should strictly filter exercise pool by metadata without fake level substitution', () => {
      const pool = Object.values(PRACTICE_EXERCISE_POOL);
      expect(pool.filter((ex) => ex.hskLevel === 1).length).toBe(2);
      expect(pool.filter((ex) => ex.hskLevel === 2).length).toBe(13);
      expect(pool.filter((ex) => ex.hskLevel === 4).length).toBe(0);
    });

    it('should track mistake records categorized by skill', () => {
      expect(MOCK_MISTAKE_RECORDS.length).toBeGreaterThan(0);
      expect(MOCK_MISTAKE_RECORDS.filter((m) => m.skill === 'grammar').length).toBeGreaterThan(0);
      expect(MOCK_MISTAKE_RECORDS.filter((m) => m.skill === 'vocabulary').length).toBeGreaterThan(0);
    });
  });
});
