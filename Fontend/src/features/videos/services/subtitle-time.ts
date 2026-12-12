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
