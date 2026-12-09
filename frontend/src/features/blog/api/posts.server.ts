import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import createClient from 'openapi-fetch';
import { toApiError } from '@/shared/api/errors';
import type { Page, paths, Schemas } from '@/shared/api/types';
import { readServerEnv } from '@/shared/config/env';
import { authorCacheTag, postCacheTag } from '../model/paths';

export type PostSummary = Schemas['PostSummaryDto'];
export type Post = Schemas['PostDto'];
export type AuthorPage = Schemas['AuthorPageDto'];

/**
 * The public blog endpoints need no session, so these loaders send no cookies (the pages stay
 * cacheable and nothing private can leak into a shared cache). Only published, visible posts by
 * active authors come back (BLG-02, GEN-10).
 */
function publicApi() {
  return createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
}

/**
 * BLG-02 / BLG-09: one page of published posts. Without a keyword the newest come first; with one
 * the API searches title, tags and author name and orders by likes + comments, so that server order
 * is kept as it is. Rendered per request (dynamic SSR), so counts and new posts are always live. A
 * failure throws (an ApiError, or the network error), so the route's error boundary shows what went
 * wrong with a Retry button (GEN-16).
 */
export async function listPosts(
  page: number,
  q?: string,
): Promise<Page<PostSummary>> {
  const { data, error, response } = await publicApi().GET('/api/posts', {
    params: { query: { page, ...(q ? { q } : {}) } },
  });
  if (!data) throw toApiError(response, error);
  return { ...data, items: data.items ?? [] };
}

/** BLG-08: one page of the published posts with a tag, newest first (dynamic SSR, like the listing). */
export async function listTagPosts(
  tag: string,
  page: number,
): Promise<Page<PostSummary>> {
  const { data, error, response } = await publicApi().GET(
    '/api/tags/{tag}/posts',
    { params: { path: { tag }, query: { page } } },
  );
  if (!data) throw toApiError(response, error);
  return { ...data, items: data.items ?? [] };
}

/**
 * BLG-02: one published post, cached and shared by all visitors (ISR, brief section 9). Drafts,
 * hidden posts and unknown ids are null ("not found"). A failure throws instead of returning, so an
 * outage is never cached; the route's error boundary offers a retry.
 *
 * The cache is short so a post an admin hides (GEN-10), its author deletes (BLG-04) or whose author
 * is deactivated (ACC-12) disappears within minutes even without revalidation. The Server Actions
 * for those changes must also call `updateTag(postCacheTag(id))`, which drops it at once.
 */
export async function getPublishedPost(id: string): Promise<Post | null> {
  'use cache';
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(postCacheTag(id));
  const { data, response } = await publicApi().GET('/api/posts/{id}', {
    params: { path: { id } },
  });
  if (data) return data;
  if (response.status === 404 || response.status === 400) return null;
  throw new Error(`Could not load the post (HTTP ${response.status})`);
}

/**
 * BLG-12: an author's public page, cached and shared by all visitors (ISR, brief section 9), fetched
 * without cookies like the post page. An unknown or deactivated author is null ("not found"); a
 * failure throws so an outage is never cached. Each page of posts and itineraries is its own cache
 * entry. Revalidated by its author tag, and by the short cache life for anything else (a hidden or
 * deleted post, a deactivated author).
 */
export async function getAuthorPage(
  id: string,
  page: number,
  itinerariesPage: number,
): Promise<AuthorPage | null> {
  'use cache';
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag(authorCacheTag(id));
  const { data, response } = await publicApi().GET('/api/authors/{id}', {
    params: { path: { id }, query: { page, itinerariesPage } },
  });
  if (data) return data;
  if (response.status === 404 || response.status === 400) return null;
  throw new Error(`Could not load the author (HTTP ${response.status})`);
}
