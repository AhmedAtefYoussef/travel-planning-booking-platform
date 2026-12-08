import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import createClient from 'openapi-fetch';
import { toApiError } from '@/shared/api/errors';
import type { Page, paths, Schemas } from '@/shared/api/types';
import { readServerEnv } from '@/shared/config/env';
import { postCacheTag } from '../model/paths';

export type PostSummary = Schemas['PostSummaryDto'];
export type Post = Schemas['PostDto'];

/**
 * The public blog endpoints need no session, so these loaders send no cookies (the pages stay
 * cacheable and nothing private can leak into a shared cache). Only published, visible posts by
 * active authors come back (BLG-02, GEN-10).
 */
function publicApi() {
  return createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
}

/**
 * BLG-02: one page of published posts, newest first. Rendered per request (dynamic SSR), so counts
 * and new posts are always live. A failure throws (an ApiError, or the network error), so the
 * route's error boundary shows what went wrong with a Retry button (GEN-16).
 */
export async function listPosts(page: number): Promise<Page<PostSummary>> {
  const { data, error, response } = await publicApi().GET('/api/posts', {
    params: { query: { page } },
  });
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
