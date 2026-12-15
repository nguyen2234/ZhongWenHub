import { describe, expect, it } from 'bun:test';
import { getSupportPage } from '../management/admin/pages/operations/admin-support-pagination';

describe('Admin support pagination', () => {
  it('keeps each page distinct and clamps a page after filtering', () => {
    const rows = Array.from({ length: 23 }, (_, index) => index + 1);
    expect(getSupportPage(rows, 1).items).toEqual(rows.slice(0, 10));
    expect(getSupportPage(rows, 2).items).toEqual(rows.slice(10, 20));
    expect(getSupportPage(rows, 3)).toEqual({ page: 3, pageCount: 3, items: [21, 22, 23] });
    expect(getSupportPage([1], 3)).toEqual({ page: 1, pageCount: 1, items: [1] });
    expect(getSupportPage([], 1)).toEqual({ page: 1, pageCount: 1, items: [] });
  });
});
