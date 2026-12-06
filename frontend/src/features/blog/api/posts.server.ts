import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import createClient from 'openapi-fetch';
import type { Page, paths, Schemas } from '@/shared/api/types';
import { readServerEnv } from '@/shared/config/env';
import { postCacheTag } from '../model/paths';

export type PostSummary = Schemas['PostSummaryDto'];
export type Post = Schemas['PostDto'];

export type LoadResult<T> =
  { ok: true; data: T } | { ok: false; reason: string };

/** Shown when the API cannot be reached at all (connection refused, reset, DNS). */
const UNREACHABLE =
  'The blog is not reachable right now. Please try again in a moment.';

/**
 * The public blog endpoints need no session, so these loaders send no cookies (the pages stay
 * cacheable and nothing private can leak into a shared cache). Only published, visible posts by
 * active authors come back (BLG-02, GEN-10).
 */
function publicApi() {
  return createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
}

function reasonOf(error: unknown): string {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : UNREACHABLE;
}

type PageBody = Omit<Page<PostSummary>, 'items'> & { items?: PostSummary[] };

async function loadPage(
  call: () => Promise<{ data?: PageBody; error?: unknown }>,
): Promise<LoadResult<Page<PostSummary>>> {
  try {
    const { data, error } = await call();
    return data
      ? { ok: true, data: { ...data, items: data.items ?? [] } }
      : { ok: false, reason: reasonOf(error) };
  } catch {
    return { ok: false, reason: UNREACHABLE };
  }
}

/**
 * BLG-02: one page of published posts, newest first. Rendered per request (dynamic SSR), so counts
 * and new posts are always live.
 */
export function listPosts(page: number) {
  return loadPage(() =>
    publicApi().GET('/api/posts', { params: { query: { page } } }),
  );
}

/**
 * BLG-02: one published post, cached and shared by all visitors (ISR, brief section 9). It is tagged
 * with the post id so an edit, delete or new comment can revalidate exactly this post; otherwise it
 * refreshes within minutes. Drafts, hidden posts and unknown ids are null ("not found"). A failure
 * throws instead of returning, so an outage is never cached; the route's error boundary offers a retry.
 */
export async function getPublishedPost(id: string): Promise<Post | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag(postCacheTag(id));
  const { data, response } = await publicApi().GET('/api/posts/{id}', {
    params: { path: { id } },
  });
  if (data) return data;
  if (response.status === 404 || response.status === 400) return null;
  throw new Error(`Could not load the post (HTTP ${response.status})`);
}
