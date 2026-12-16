import type { QuestionImportItemPayload } from './question-bank.service';

function parseCsvRows(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

export function normalizeParsedPayload(rawText: string, sourceId: string, sourceLicense: string): QuestionImportItemPayload[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const list: any[] = Array.isArray(parsed) ? parsed : (parsed.items || parsed.questions || []);
    return list.map((entry) => {
      const item = entry?.payload ?? entry;
      return {
      type: String(item.type || 'multiple-choice'),
      skill: String(item.skill || 'reading'),
      hskLevel: Number(item.hskLevel || item.hsk || 1),
      difficulty: item.difficulty ? String(item.difficulty) : 'MEDIUM',
      title: String(item.title || ''),
      instruction: String(item.instruction || 'Chọn đáp án đúng nhất.'),
      promptHanzi: item.promptHanzi ?? item.text ?? undefined,
      promptPinyin: item.promptPinyin ?? undefined,
      promptVietnamese: item.promptVietnamese ?? undefined,
      audioUrl: item.audioUrl ?? undefined,
      options: Array.isArray(item.options) ? item.options.map(String) : undefined,
      correctOptionIndex: typeof item.correctOptionIndex === 'number' ? item.correctOptionIndex : undefined,
      correctAnswer: item.correctAnswer ?? undefined,
      matchingPairs: Array.isArray(item.matchingPairs) ? item.matchingPairs.map((pair: any) => ({
        id: String(pair.id ?? ''), hanzi: String(pair.hanzi ?? ''), meaning: String(pair.meaning ?? ''),
      })) : undefined,
      sentenceTokens: Array.isArray(item.sentenceTokens) ? item.sentenceTokens.map(String) : undefined,
      readingPassage: item.readingPassage ?? undefined,
      clozeBlanks: Array.isArray(item.clozeBlanks) ? item.clozeBlanks.map((blank: any) => ({
        id: String(blank.id ?? ''), answer: String(blank.answer ?? ''),
        options: Array.isArray(blank.options) ? blank.options.map(String) : undefined,
      })) : undefined,
      explanation: item.explanation ?? undefined,
      tags: item.tags ?? undefined,
      sourceId: item.sourceId || sourceId,
      sourceLicense: item.sourceLicense || sourceLicense,
      };
    });
  }

  const rows = parseCsvRows(trimmed);
  return rows.map((r) => {
    const opts = r.options ? r.options.split('|').map((s) => s.trim()).filter(Boolean) : undefined;
    const parseArray = (value?: string): any[] | undefined => {
      if (!value?.trim()) return undefined;
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) throw new Error('Trường dữ liệu có cấu trúc phải là một mảng JSON.');
      return parsed;
    };
    return {
      type: r.type || 'multiple-choice',
      skill: r.skill || 'reading',
      hskLevel: Number(r.hskLevel || 1),
      difficulty: r.difficulty || 'MEDIUM',
      title: r.title || '',
      instruction: r.instruction || 'Chọn đáp án đúng nhất.',
      promptHanzi: r.promptHanzi || undefined,
      promptPinyin: r.promptPinyin || undefined,
      promptVietnamese: r.promptVietnamese || undefined,
      audioUrl: r.audioUrl || undefined,
      options: opts,
      correctOptionIndex: r.correctOptionIndex !== '' && r.correctOptionIndex !== undefined ? Number(r.correctOptionIndex) : undefined,
      correctAnswer: r.correctAnswer || undefined,
      matchingPairs: parseArray(r.matchingPairs),
      sentenceTokens: parseArray(r.sentenceTokens)?.map(String),
      readingPassage: r.readingPassage || undefined,
      clozeBlanks: parseArray(r.clozeBlanks),
      explanation: r.explanation || undefined,
      tags: r.tags || undefined,
      sourceId: r.sourceId || sourceId,
      sourceLicense: r.sourceLicense || sourceLicense,
    };
  });
}
