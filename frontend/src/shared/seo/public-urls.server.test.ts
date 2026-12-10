import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('@/shared/config/env', () => ({
  readServerEnv: () => ({ BACKEND_URL: 'http://api.test' }),
}));
const GET = vi.hoisted(() => vi.fn());
vi.mock('openapi-fetch', () => ({ default: () => ({ GET }) }));

import { cacheLife } from 'next/cache';
import {
  collectPages,
  loadPublicContentUrls,
  MAX_SITEMAP_PAGES,
} from './public-urls.server';

const ok = (data: unknown) => ({
  data,
  response: new Response(null, { status: 200 }),
});
const post = (id: string, authorId: string, publishedAt: string) => ({
  id,
  author: { id: authorId, name: 'A' },
  publishedAt,
});

beforeEach(() => {
  GET.mockReset();
});

describe('GEN-15 collectPages', () => {
  it('reads every page up to the last one', async () => {
    const fetchPage = vi.fn(async (page: number) => ({
      items: [page],
      totalPages: 3,
    }));
    await expect(collectPages(fetchPage)).resolves.toEqual([1, 2, 3]);
  });

  it('keeps what it has when a page fails, and never throws', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({ items: ['a'], totalPages: 5 })
      .mockRejectedValueOnce(new Error('down'));
    await expect(collectPages(fetchPage)).resolves.toEqual(['a']);
  });

  it('stops at an empty page and at the safety cap', async () => {
    await expect(
      collectPages(async () => ({ items: [], totalPages: 9 })),
    ).resolves.toEqual([]);
    const endless = vi.fn(async () => ({ items: [1], totalPages: 1000 }));
    await collectPages(endless);
    expect(endless).toHaveBeenCalledTimes(MAX_SITEMAP_PAGES);
  });
});

describe('GEN-15 loadPublicContentUrls', () => {
  it('lists posts, their distinct authors and public itineraries, cookie-free and cached', async () => {
    GET.mockImplementation(async (path: string) =>
      path === '/api/posts'
        ? ok({
            items: [
              post('p1', 'u1', '2026-11-01T00:00:00.000Z'),
              post('p2', 'u1', '2026-12-01T00:00:00.000Z'),
              post('p3', 'u2', '2026-10-01T00:00:00.000Z'),
            ],
            totalPages: 1,
          })
        : ok({
            items: [{ id: 'i 1', updatedAt: '2026-11-20T00:00:00.000Z' }],
            totalPages: 1,
          }),
    );

    const urls = await loadPublicContentUrls();

    expect(urls.map((u) => u.path)).toEqual([
      '/blog/p1',
      '/blog/p2',
      '/blog/p3',
      '/authors/u1',
      '/authors/u2',
      '/itineraries/i%201',
    ]);
    expect(urls.find((u) => u.path === '/authors/u1')?.lastModified).toEqual(
      new Date('2026-12-01T00:00:00.000Z'),
    );
    expect(cacheLife).toHaveBeenCalledWith(
      expect.objectContaining({ revalidate: 3600 }),
    );
    // Cookie-free: the client is built from the backend URL only, so it has nothing to forward.
    for (const call of GET.mock.calls)
      expect(JSON.stringify(call[1])).not.toMatch(/cookie/i);
  });

  it('returns an empty list, not an error, when the API is unreachable', async () => {
    GET.mockImplementation(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(loadPublicContentUrls()).resolves.toEqual([]);
  });

  it('skips a list the API refuses', async () => {
    GET.mockResolvedValue({
      error: {},
      response: new Response(null, { status: 503 }),
    });
    await expect(loadPublicContentUrls()).resolves.toEqual([]);
  });
});
