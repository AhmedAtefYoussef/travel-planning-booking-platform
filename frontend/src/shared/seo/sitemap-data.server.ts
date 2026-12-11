import 'server-only';
import { cacheLife } from 'next/cache';
import createClient from 'openapi-fetch';
import type { paths } from '@/shared/api/types';
import { readServerEnv } from '@/shared/config/env';
import type { SitemapItinerary, SitemapPost } from './sitemap-entries';

/** At most this many result pages (10 items each) per kind, so the sitemap stays small and quick. */
export const SITEMAP_MAX_PAGES = 5;

/**
 * The published posts and public itineraries to list in the sitemap, read without cookies (only
 * public, visible content comes back: BLG-02, ITN-20, GEN-10). Cached for an hour like the pages
 * themselves. A failed page throws, so a partial list is never cached; the caller falls back to
 * the static pages.
 */
export async function loadSitemapContent(): Promise<{
  posts: SitemapPost[];
  itineraries: SitemapItinerary[];
}> {
  'use cache';
  cacheLife('hours');
  const api = createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
  const posts: SitemapPost[] = [];
  const itineraries: SitemapItinerary[] = [];

  for (let page = 1; page <= SITEMAP_MAX_PAGES; page += 1) {
    const { data, response } = await api.GET('/api/posts', {
      params: { query: { page } },
    });
    if (!response.ok || !data) throw new Error('GET /api/posts failed');
    for (const post of data.items ?? [])
      posts.push({ id: post.id, publishedAt: post.publishedAt });
    if (page >= (data.totalPages ?? 0)) break;
  }

  for (let page = 1; page <= SITEMAP_MAX_PAGES; page += 1) {
    const { data, response } = await api.GET('/api/itineraries/public/search', {
      params: { query: { page } },
    });
    if (!response.ok || !data) throw new Error('GET public itineraries failed');
    for (const itinerary of data.items ?? [])
      itineraries.push({ id: itinerary.id, updatedAt: itinerary.updatedAt });
    if (page >= (data.totalPages ?? 0)) break;
  }

  return { posts, itineraries };
}
