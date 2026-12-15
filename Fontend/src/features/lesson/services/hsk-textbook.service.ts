import { lessonContentService } from './lesson-content.service';
import { LessonPlayerAdapter } from '../adapters/lesson-player.adapter';
import { findLessonMetadata, getAllCurriculumLessons, HSK_CURRICULUM } from '../../learning/data/curriculumData';
import type { LessonReadingPassageDTO } from '../types/lesson-content.types';
import type { LessonData, DialogueLine } from '../types';

export interface TextbookVocabulary {
  id: string | number;
  orderNumber: number;
  hanzi: string;
  pinyin: string;
  meaning: string;
  partOfSpeech?: string;
  hskLevel?: number;
  radical?: string;
  strokeCount?: number;
  exampleHanzi: string;
  examplePinyin: string;
  exampleMeaning: string;
  audioUrl?: string;
}

export interface TextbookGrammar {
  id: string;
  title: string;
  structure: string;
  explanation: string;
  usageNote?: string;
  examples: {
    hanzi: string;
    pinyin: string;
    meaning: string;
  }[];
}

export interface TextbookDialogue {
  title: string;
  contextDescription: string;
  /** Complete dialogue recording; used for play-all, never for individual lines. */
  audioUrl?: string;
  speakers: { id: string; name: string; role: string; avatarChar: string }[];
  lines: DialogueLine[];
}

export interface HskTextbookData {
  lessonId: string;
  sourceLessonId?: string;
  hskLevel: number;
  unitNumber: number;
  unitTitleVi: string;
  lessonNumber: number;
  titleZh: string;
  titleVi: string;
  pinyin: string;
  summary: string;
  objectives: string[];
  durationMinutes: number;
  xpReward: number;
  vocabularies: TextbookVocabulary[];
  grammars: TextbookGrammar[];
  dialogue: TextbookDialogue;
  readingPassage?: LessonReadingPassageDTO;
  playerLessonData: LessonData;
  isAvailable: boolean;
  isDraftFallback: boolean;
}

class HskTextbookService {
  private getLocalAudioUrl(hskLevel: number, lessonNumber: number, kind: 'dialogue' | 'listening'): string | undefined {
    const lessonCounts: Record<number, number> = { 1: 15, 2: 15, 3: 20, 4: 20, 5: 30, 6: 40 };
    const maxLesson = lessonCounts[hskLevel];
    if (!maxLesson || !Number.isInteger(lessonNumber) || lessonNumber < 1 || lessonNumber > maxLesson) {
      return undefined;
    }
    // Keep this relative so the shared playback manager can apply import.meta.env.BASE_URL.
    return `audio/hsk${hskLevel}/les${lessonNumber}_${kind}.mp3`;
  }

  /**
   * Loads normalized Textbook data for a given lessonId.
   * Matches curriculum metadata, lesson detail DTO, authentic vocabulary items,
   * grammar points and interactive dialogue.
   */
  async getTextbookLesson(lessonId: string): Promise<HskTextbookData> {
    const detailDto = await lessonContentService.getLessonDetail(lessonId);
    // Curriculum metadata matching
    const meta = findLessonMetadata(lessonId);
    const isGuidId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lessonId);
    if (!meta && !isGuidId) {
      throw new Error('Không tìm thấy mã bài học trong giáo trình.');
    }
    const playerLessonData = LessonPlayerAdapter.adaptLessonDetail(detailDto);
    const hskLevel = Number.parseInt(detailDto.hskLevel.code.replace(/\D/g, ''), 10) || 0;
    const lessonNumber = detailDto.lessonNumber;
    const unitNumber = detailDto.unitNumber ?? 0;
    const localDialogueAudioUrl = this.getLocalAudioUrl(hskLevel, lessonNumber, 'dialogue');
    const localListeningAudioUrl = this.getLocalAudioUrl(hskLevel, lessonNumber, 'listening');
    const dialogueAudioUrl = detailDto.dialogue?.audioUrl?.trim() || localDialogueAudioUrl;
    const listeningAudioUrl = detailDto.listenings?.[0]?.audioUrl?.trim() || localListeningAudioUrl;
    // The legacy step player is also consumed by the textbook practice modal.
    // Preserve server URLs and only fill the missing audio field.
    if (!playerLessonData.listening.audioUrl?.trim() && listeningAudioUrl) {
      playerLessonData.listening.audioUrl = listeningAudioUrl;
    }

    // Resolve Unit Title
    let unitTitleVi = '';
    const levelData = HSK_CURRICULUM[hskLevel];
    if (levelData) {
      const u = levelData.units.find((item) => item.unitNumber === unitNumber);
      if (u) unitTitleVi = u.vietnameseTitle;
    }

    const titleZh = detailDto.intro.titleZh;
    const titleVi = detailDto.intro.titleVi;
    const pinyin = detailDto.intro.pinyinTitle || '';
    const summary = detailDto.intro.summary || '';
    const objectives = detailDto.intro.objectives || [];

    // 1. Resolve authentic Vocabularies
    // PRIORITY 1: Live Backend API / Adapted Lesson Data (Single Source of Truth)
    let vocabularies: TextbookVocabulary[] = [];

    if (playerLessonData.vocabulary && playerLessonData.vocabulary.length > 0) {
      vocabularies = playerLessonData.vocabulary.map((item, idx) => ({
        id: item.id,
        orderNumber: idx + 1,
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        meaning: item.meaning,
        partOfSpeech: item.partOfSpeech || 'Từ vựng',
        hskLevel,
        exampleHanzi: item.exampleHanzi,
        examplePinyin: item.examplePinyin,
        exampleMeaning: item.exampleMeaning,
        audioUrl: item.audioUrl,
      }));
    } else if (detailDto.vocabularies && detailDto.vocabularies.length > 0) {
      vocabularies = detailDto.vocabularies.map((v, idx) => ({
        id: v.id,
        orderNumber: idx + 1,
        hanzi: v.simplified,
        pinyin: v.pinyin,
        meaning: v.meaningVi,
        partOfSpeech: v.partOfSpeech || 'Từ vựng',
        hskLevel,
        exampleHanzi: v.customExampleZh || '',
        examplePinyin: v.customExamplePinyin || '',
        exampleMeaning: v.customExampleVi || '',
        audioUrl: v.audioUrl,
      }));
    }

    // 2. Resolve authentic Grammar Points
    // PRIORITY 1: Live Backend API / detailDto.grammars
    const grammars: TextbookGrammar[] = [];
    if (detailDto.grammars && detailDto.grammars.length > 0) {
      detailDto.grammars.forEach((g) => {
        grammars.push({
          id: g.id || g.grammarPointId,
          title: g.title,
          structure: g.structureFormula || '',
          explanation: g.explanation || '',
          usageNote: g.lessonNotes,
          examples: (g.examples || []).map((e: any) => ({
            hanzi: e.zh || e.hanzi || '',
            pinyin: e.pinyin || '',
            meaning: e.meaningVi || e.meaning || '',
          })),
        });
      });
    } else if (playerLessonData.grammar && playerLessonData.grammar.examples && playerLessonData.grammar.examples.length > 0) {
      grammars.push({
        id: 'gp-primary',
        title: playerLessonData.grammar.title,
        structure: playerLessonData.grammar.patternFormula,
        explanation: playerLessonData.grammar.explanation || playerLessonData.grammar.subtitle,
        usageNote: playerLessonData.grammar.commonMistake
          ? `Lưu ý: Tránh dùng sai: ${playerLessonData.grammar.commonMistake.wrong} -> Đúng: ${playerLessonData.grammar.commonMistake.right}. ${playerLessonData.grammar.commonMistake.note}`
          : undefined,
        examples: playerLessonData.grammar.examples.map((e) => ({
          hanzi: e.hanzi,
          pinyin: e.pinyin,
          meaning: e.meaning,
        })),
      });
    }

    // 3. Resolve Dialogue - No fake dialogue generation!
    const dialogueSource = playerLessonData.dialogue;
    const dialogueLines: DialogueLine[] = (dialogueSource?.lines && dialogueSource.lines.length > 0)
      ? dialogueSource.lines
      : [];

    const dialogue: TextbookDialogue = {
      title: dialogueSource?.title || `Hội thoại bài học: ${titleZh}`,
      contextDescription: dialogueSource?.situation || detailDto.intro.summary || '',
      audioUrl: dialogueAudioUrl,
      speakers: dialogueLines.length > 0 ? [
        {
          id: 'speaker-a',
          name: dialogueLines[0]?.speakerName || 'Người A',
          role: dialogueLines[0]?.speakerRole || 'Nhân vật',
          avatarChar: dialogueLines[0]?.speakerName?.charAt(0) || 'A',
        },
        {
          id: 'speaker-b',
          name: dialogueLines.find((l) => l.speaker === 'B')?.speakerName || dialogueLines[1]?.speakerName || 'Người B',
          role: dialogueLines.find((l) => l.speaker === 'B')?.speakerRole || dialogueLines[1]?.speakerRole || 'Nhân vật',
          avatarChar: (dialogueLines.find((l) => l.speaker === 'B')?.speakerName || dialogueLines[1]?.speakerName || 'B').charAt(0) || 'B',
        },
      ] : [],
      lines: dialogueLines,
    };

    // 4. Resolve Reading Passage - Authentic backend only
    const readingPassage = detailDto.readingPassage;

    return {
      lessonId,
      sourceLessonId: detailDto.id,
      hskLevel,
      unitNumber,
      unitTitleVi,
      lessonNumber,
      titleZh,
      titleVi,
      pinyin: pinyin || '',
      summary,
      objectives,
      durationMinutes: detailDto.intro.durationMinutes || 0,
      xpReward: detailDto.intro.xpReward || 0,
      vocabularies,
      grammars,
      dialogue,
      readingPassage,
      playerLessonData,
      isAvailable: true,
      isDraftFallback: !meta,
    };
  }

  /**
   * Resolve the next curriculum lesson ID in sequential learning order
   */
  getNextLessonId(currentLessonId: string): string | null {
    const all = getAllCurriculumLessons();
    const idx = all.findIndex(
      (l) => l.id === currentLessonId || l.dbId === currentLessonId || String(l.lessonNumber) === currentLessonId || l.id === `les-${currentLessonId}`
    );
    if (idx >= 0 && idx < all.length - 1) {
      return all[idx + 1].dbId || all[idx + 1].id;
    }
    return null;
  }

  /**
   * Resolve the previous curriculum lesson ID in sequential learning order
   */
  getPrevLessonId(currentLessonId: string): string | null {
    const all = getAllCurriculumLessons();
    const idx = all.findIndex(
      (l) => l.id === currentLessonId || l.dbId === currentLessonId || String(l.lessonNumber) === currentLessonId || l.id === `les-${currentLessonId}`
    );
    if (idx > 0) {
      return all[idx - 1].dbId || all[idx - 1].id;
    }
    return null;
  }
}

export const hskTextbookService = new HskTextbookService();
