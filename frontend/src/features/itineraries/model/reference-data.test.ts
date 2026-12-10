import { describe, expect, it, vi } from 'vitest';
import type { Page } from '@/shared/api/types';
import {
  fetchAllPages,
  MAX_REFERENCE_PAGES,
  namesFor,
  toPage,
} from './reference-data';

function page<T>(items: T[], pageNo: number, totalPages: number): Page<T> {
  return { items, page: pageNo, limit: 10, total: totalPages * 10, totalPages };
}

describe('fetchAllPages', () => {
  it('collects every page in order and stops at the last one', async () => {
    const fetchPage = vi.fn(async (p: number) =>
      page([`a${p}`, `b${p}`], p, 3),
    );
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([
      'a1',
      'b1',
      'a2',
      'b2',
      'a3',
      'b3',
    ]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  it('stops at a failed page and keeps what it has', async () => {
    const fetchPage = vi.fn(async (p: number) =>
      p === 1 ? page(['x'], 1, 4) : undefined,
    );
    await expect(fetchAllPages(fetchPage)).resolves.toEqual(['x']);
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it('stops at an empty page', async () => {
    const fetchPage = vi.fn(async () => page<string>([], 1, 0));
    await expect(fetchAllPages(fetchPage)).resolves.toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('never loops past the safety limit', async () => {
    const fetchPage = vi.fn(async (p: number) => page([p], p, 10_000));
    const rows = await fetchAllPages(fetchPage);
    expect(rows).toHaveLength(MAX_REFERENCE_PAGES);
    expect(fetchPage).toHaveBeenCalledTimes(MAX_REFERENCE_PAGES);
  });
});

describe('namesFor', () => {
  it('maps codes to names and keeps unknown codes', () => {
    const names = new Map([['EG', 'Egypt']]);
    expect(namesFor(['EG', 'ZZ'], names)).toEqual(['Egypt', 'ZZ']);
  });
});

describe('toPage', () => {
  it('turns a missing items list into an empty one', () => {
    expect(
      toPage({ page: 1, limit: 10, total: 0, totalPages: 0 }).items,
    ).toEqual([]);
  });
});
