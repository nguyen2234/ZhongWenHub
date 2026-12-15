// SQL Server returns UTC DateTime values without a zone on older responses.
export function parseHomeworkUtcDate(iso: string): number {
  const trimmed = iso.trim();
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const normalized = !hasZone && /^\d{4}-\d{2}-\d{2}T/.test(trimmed) ? `${trimmed}Z` : trimmed;
  return Date.parse(normalized);
}
