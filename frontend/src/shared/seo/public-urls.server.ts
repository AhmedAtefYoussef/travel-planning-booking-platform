import 'server-only';
import { cacheLife } from 'next/cache';
import createClient from 'openapi-fetch';
import { readServerEnv } from '@/shared/config/env';
import { ROUTES } from '@/shared/config/routes';
import type { paths } from '@/shared/api/types';

/** Pages that anyone can open without signing in and that are worth indexing. */
export const STATIC_PUBLIC_PATHS = [
  ROUTES.home,
  ROUTES.flights,
  ROUTES.hotels,
  ROUTES.itineraries,
  ROUTES.blog,
] as const;

/** One URL for the sitemap: an absolute-path (`/blog/abc`) and when it last changed. */
export type PublicUrl = { path: string; lastModified?: Date };

/** The API pages every list by 10 (GEN-05); this cuts a runaway loop off (500 entries per list). */
export const MAX_SITEMAP_PAGES = 50;

type ApiPage<T> = { items?: T[]; totalPages: number };

/**
 * Reads a list page by page until the last one. A failed page ends the list there, so the sitemap
 * is shorter rather than the whole build or request failing when the API is down.
 */
export async function collectPages<T>(
  fetchPage: (page: number) => Promise<ApiPage<T> | undefined>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= MAX_SITEMAP_PAGES; page++) {
    let result: ApiPage<T> | undefined;
    try {
      result = await fetchPage(page);
    } catch {
      break;
    }
    const items = result?.items ?? [];
    if (!result || items.length === 0) break;
    rows.push(...items);
    if (page >= result.totalPages) break;
  }
  return rows;
}

const asDate = (value: string | null | undefined) =>
  value ? new Date(value) : undefined;

/**
 * GEN-15 (brief section 9): the public, indexable detail pages read from the public API without the
 * visitor's cookies (so the result is the same for everyone and can be cached): published blog
 * posts, the authors who wrote them and public itineraries. Cached like ISR: a new post shows in
 * the sitemap within the hour. Errors never throw; an unreachable API yields fewer URLs.
 */
export async function loadPublicContentUrls(): Promise<PublicUrl[]> {
  'use cache';
  cacheLife({ stale: 300, revalidate: 3600, expire: 86400 });

  const api = createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });

  const [posts, itineraries] = await Promise.all([
    collectPages(async (page) => {
      const { data, response } = await api.GET('/api/posts', {
        params: { query: { page } },
      });
      return response.ok ? data : undefined;
    }),
    collectPages(async (page) => {
      const { data, response } = await api.GET(
        '/api/itineraries/public/search',
        { params: { query: { page } } },
      );
      return response.ok ? data : undefined;
    }),
  ]);

  const authors = new Map<string, Date | undefined>();
  for (const post of posts) {
    const published = asDate(post.publishedAt);
    const seen = authors.get(post.author.id);
    if (
      !authors.has(post.author.id) ||
      (published && (!seen || published > seen))
    )
      authors.set(post.author.id, published);
  }

  return [
    ...posts.map((post) => ({
      path: `${ROUTES.blog}/${encodeURIComponent(post.id)}`,
      lastModified: asDate(post.publishedAt),
    })),
    ...[...authors].map(([id, lastModified]) => ({
      path: `/authors/${encodeURIComponent(id)}`,
      lastModified,
    })),
    ...itineraries.map((itinerary) => ({
      path: `${ROUTES.itineraries}/${encodeURIComponent(itinerary.id)}`,
      lastModified: asDate(itinerary.updatedAt),
    })),
  ];
}
