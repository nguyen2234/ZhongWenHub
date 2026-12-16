import type { SharedExerciseItem } from '../../exercise-engine';
import type { AdaptiveRecommendationsResponse } from '../services/practice-question-bank.service';

export type CanonicalPracticeFormatType =
  | 'sentence-order'
  | 'fill-blank'
  | 'multiple-choice'
  | 'matching'
  | 'listen-choice'
  | 'listen-fill-blank'
  | 'listen-order'
  | 'reading-cloze';

export interface PracticeFormatDefinition {
  orderLabel: string;
  type: CanonicalPracticeFormatType;
  title: string;
  description: string;
  supportedInRenderer: boolean;
  unavailableReason: string;
}

export interface PracticeFormatAvailability {
  count: number;
  availableHskLevels: number[];
  isAvailable: boolean;
  statusLabel: string;
}

export const PRACTICE_FORMATS: PracticeFormatDefinition[] = [
  {
    orderLabel: 'A',
    type: 'multiple-choice',
    title: 'Chọn đáp án',
    description: 'Chọn phương án phù hợp với câu hỏi và ngữ cảnh.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi trắc nghiệm xuất bản cho lựa chọn này.',
  },
  {
    orderLabel: 'B',
    type: 'fill-blank',
    title: 'Điền từ vào chỗ trống',
    description: 'Chọn hoặc nhập phần còn thiếu theo ngữ cảnh câu.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi điền từ đã xuất bản cho lựa chọn hiện tại.',
  },
  {
    orderLabel: 'C',
    type: 'sentence-order',
    title: 'Sắp xếp câu',
    description: 'Đưa các từ hoặc cụm từ về đúng trật tự câu tiếng Trung.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi sắp xếp câu đã xuất bản cho lựa chọn này.',
  },
  {
    orderLabel: 'D',
    type: 'matching',
    title: 'Nối cặp tương ứng',
    description: 'Ghép nội dung tiếng Trung với nghĩa hoặc lựa chọn tương ứng.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi nối cặp xuất bản cho lựa chọn này.',
  },
  {
    orderLabel: 'E',
    type: 'listen-choice',
    title: 'Nghe và chọn',
    description: 'Nghe âm thanh của câu hỏi rồi chọn đáp án phù hợp.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi nghe và chọn xuất bản cho lựa chọn này.',
  },
  {
    orderLabel: 'F',
    type: 'listen-fill-blank',
    title: 'Nghe điền từ còn thiếu',
    description: 'Nghe câu tiếng Trung và nhập phần còn thiếu.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi nghe điền từ xuất bản cho lựa chọn này.',
  },
  {
    orderLabel: 'G',
    type: 'listen-order',
    title: 'Nghe và sắp xếp câu',
    description: 'Nghe âm thanh rồi sắp xếp các thành phần thành câu hoàn chỉnh.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi nghe và sắp xếp xuất bản cho lựa chọn này.',
  },
  {
    orderLabel: 'H',
    type: 'reading-cloze',
    title: 'Đọc và điền nhiều chỗ trống',
    description: 'Hoàn thiện nhiều chỗ trống trong một đoạn đọc.',
    supportedInRenderer: true,
    unavailableReason: 'Chưa có câu hỏi đọc điền nhiều chỗ trống xuất bản cho lựa chọn này.',
  },
];

export function resolveDynamicHskLevels(
  meta?: AdaptiveRecommendationsResponse | null,
  fallbackPool?: Record<string, SharedExerciseItem>
): number[] {
  if (meta) {
    if (Array.isArray(meta.availableHskLevels) && meta.availableHskLevels.length > 0) {
      return [...new Set(meta.availableHskLevels.filter((n) => Number.isInteger(n) && n > 0))].sort(
        (a, b) => a - b
      );
    }
    if (meta.publishedByHsk) {
      return Object.entries(meta.publishedByHsk)
        .filter(([lvl, count]) => Number(lvl) > 0 && Number(count) > 0)
        .map(([lvl]) => Number(lvl))
        .sort((a, b) => a - b);
    }
    return [];
  }

  if (!fallbackPool) return [];
  const levels = new Set<number>();
  Object.values(fallbackPool).forEach((ex) => {
    if (ex.hskLevel && ex.hskLevel > 0) {
      levels.add(ex.hskLevel);
    }
  });
  return Array.from(levels).sort((a, b) => a - b);
}

export function getFormatAvailability(
  format: PracticeFormatDefinition,
  meta?: AdaptiveRecommendationsResponse | null,
  fallbackPool?: Record<string, SharedExerciseItem>,
  selectedHskLevel?: number | null
): PracticeFormatAvailability {
  if (meta) {
    const totalCount = meta.publishedByType?.[format.type] ?? 0;
    const rawLevels = meta.availableHskLevelsByType?.[format.type] ?? [];
    const sortedLevels = [...new Set(rawLevels.filter((lvl) => Number.isInteger(lvl) && lvl > 0))].sort(
      (a, b) => a - b
    );
    const hasSelectedLevel = !selectedHskLevel || sortedLevels.includes(selectedHskLevel);
    const rawCount = selectedHskLevel && meta.publishedByTypeAndHsk
      ? (meta.publishedByTypeAndHsk[format.type]?.[selectedHskLevel] ?? 0)
      : hasSelectedLevel ? totalCount : 0;
    const isAvailable = format.supportedInRenderer && rawCount > 0 && hasSelectedLevel;

    let statusLabel = format.unavailableReason;
    if (!format.supportedInRenderer) {
      statusLabel = 'Dạng bài chưa được hỗ trợ';
    } else if (!hasSelectedLevel && selectedHskLevel) {
      statusLabel = `Chưa có câu hỏi HSK ${selectedHskLevel}`;
    } else if (rawCount === 0) {
      statusLabel = format.unavailableReason;
    } else {
      statusLabel = `${rawCount} câu sẵn sàng`;
    }

    return {
      count: rawCount,
      availableHskLevels: sortedLevels,
      isAvailable,
      statusLabel,
    };
  }

  if (fallbackPool) {
    const matching = Object.values(fallbackPool).filter((ex) => {
      if (ex.type !== format.type) return false;
      if (selectedHskLevel && ex.hskLevel !== selectedHskLevel) return false;
      return true;
    });
    const levels = Array.from(
      new Set(
        Object.values(fallbackPool)
          .filter(
            (ex): ex is SharedExerciseItem & { hskLevel: number } =>
              ex.type === format.type && typeof ex.hskLevel === 'number' && ex.hskLevel > 0
          )
          .map((ex) => ex.hskLevel)
      )
    ).sort((a, b) => a - b);
    const isAvailable = format.supportedInRenderer && matching.length > 0;
    return {
      count: matching.length,
      availableHskLevels: levels,
      isAvailable,
      statusLabel: isAvailable ? `${matching.length} câu sẵn sàng` : 'Chưa khả dụng',
    };
  }

  return {
    count: 0,
    availableHskLevels: [],
    isAvailable: false,
    statusLabel: 'Chưa khả dụng',
  };
}

export function formatHskRangeSummary(levels: number[], isLoading = false): string {
  if (isLoading && levels.length === 0) return 'Đang tải...';
  if (levels.length === 0) return 'Chưa có dữ liệu';
  if (levels.length === 1) return `HSK ${levels[0]}`;
  const isContiguous = levels.every((lvl, idx) => idx === 0 || lvl === levels[idx - 1] + 1);
  if (isContiguous) {
    return `HSK ${levels[0]} – HSK ${levels[levels.length - 1]}`;
  }
  return levels.map((lvl) => `HSK ${lvl}`).join(', ');
}

