import type { ClozeBlank } from '../types';

export type ClozePassagePart = { text: string } | { blankIndex: number };

/** Supports sequential ___ markers and numbered {{1}} / 【1】 markers. */
export function splitClozePassage(passage: string): ClozePassagePart[] {
  const parts: ClozePassagePart[] = [];
  let last = 0;
  let sequence = 0;
  for (const match of passage.matchAll(/_{2,}|\{\{\d+\}\}|【\d+】/g)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: passage.slice(last, index) });
    const number = match[0].match(/\d+/);
    parts.push({ blankIndex: number ? Number(number[0]) - 1 : sequence });
    sequence++;
    last = index + match[0].length;
  }
  if (last < passage.length) parts.push({ text: passage.slice(last) });
  return parts;
}

export function validateClozePassage(passage: string, blanks: ClozeBlank[]): string | null {
  if (!passage.trim() || !blanks.length || blanks.some((blank) => !blank.answer?.trim())) {
    return 'Nhập nội dung có chỗ trống và đáp án cho từng chỗ trống.';
  }
  const indexes = splitClozePassage(passage).flatMap((part) => 'blankIndex' in part ? [part.blankIndex] : []);
  if (indexes.length !== blanks.length || new Set(indexes).size !== blanks.length ||
      indexes.some((index) => index < 0 || index >= blanks.length)) {
    return 'Số và thứ tự chỗ trống phải khớp với danh sách đáp án. Dùng ___ hoặc {{1}}, {{2}}.';
  }
  if (new Set(blanks.map((blank) => blank.id)).size !== blanks.length) return 'Mã chỗ trống phải khác nhau.';
  for (const blank of blanks) {
    const options = (blank.options ?? []).map((option) => option.trim()).filter(Boolean);
    if (options.length && (new Set(options).size !== options.length || !options.includes(blank.answer!.trim()))) {
      return 'Các lựa chọn phải khác nhau và chứa đáp án đúng.';
    }
  }
  return null;
}

export function normalizeClozeBlanks(blanks: ClozeBlank[]): ClozeBlank[] {
  return blanks.map((blank) => ({
    id: blank.id,
    answer: blank.answer?.trim(),
    options: blank.options?.map((option) => option.trim()).filter(Boolean),
  }));
}
