export function subtitleSeekSeconds(startMs: number): number {
  return startMs / 1000;
}

export function isSubtitleActive(startMs: number, endMs: number, playbackSeconds: number): boolean {
  const playbackMs = playbackSeconds * 1000;
  return Number.isFinite(playbackMs) && playbackMs >= startMs && playbackMs < endMs;
}

export function parseSubtitleImport(json: string) {
  const rows: unknown = JSON.parse(json);
  if (!Array.isArray(rows)) throw new Error('Subtitle import must be an array.');
  return rows.map((row: any, index) => {
    if (!Number.isInteger(row?.startMs) || !Number.isInteger(row?.endMs) || row.startMs < 0 || row.endMs <= row.startMs || typeof row.chineseText !== 'string' || !row.chineseText.trim()) {
      throw new Error(`Invalid subtitle at row ${index + 1}.`);
    }
    return { ...row, order: index };
  });
}

export function parseYouTubeSubtitleDraft(data: unknown, durationSeconds: number) {
  if (!Array.isArray(data) || data.length === 0 || data.length > 2000) throw new Error('YouTube không trả về bản phụ đề hợp lệ.');
  return data.map((row: unknown, order) => {
    if (!row || typeof row !== 'object') throw new Error('Dữ liệu phụ đề không hợp lệ.');
    const s = row as Record<string, unknown>;
    if (typeof s.startMs !== 'number' || typeof s.endMs !== 'number' || !Number.isInteger(s.startMs) || !Number.isInteger(s.endMs)
      || s.startMs < 0 || s.endMs <= s.startMs || (durationSeconds > 0 && s.endMs > durationSeconds * 1000)
      || typeof s.chineseText !== 'string' || !s.chineseText.trim() || s.chineseText.length > 1000
      || (s.pinyin != null && (typeof s.pinyin !== 'string' || s.pinyin.length > 1000))
      || (s.vietnameseText != null && (typeof s.vietnameseText !== 'string' || s.vietnameseText.length > 1000))) {
      throw new Error(`Dòng phụ đề ${order + 1} không hợp lệ hoặc vượt thời lượng video.`);
    }
    return { order, startMs: s.startMs, endMs: s.endMs, chineseText: s.chineseText, pinyin: typeof s.pinyin === 'string' ? s.pinyin : '', vietnameseText: typeof s.vietnameseText === 'string' ? s.vietnameseText : '', vocabularyId: '' };
  });
}
