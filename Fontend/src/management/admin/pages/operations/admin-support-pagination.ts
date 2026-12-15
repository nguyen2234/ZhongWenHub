export function getSupportPage<T>(items: T[], requestedPage: number) {
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.max(1, Math.min(pageCount, requestedPage));
  return { page, pageCount, items: items.slice((page - 1) * pageSize, page * pageSize) };
}
