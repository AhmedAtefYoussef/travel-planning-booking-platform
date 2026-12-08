import 'server-only';
import { cache } from 'react';
import { serverApi } from '@/shared/api/server';
import type { Page } from '@/shared/api/types';
import type { MyPost, MyPostSummary } from '../model/editor';

/*
 * The author's own posts, read per request with the visitor's cookies and never cached (BLG-03):
 * drafts and posts hidden by an admin are private to their author.
 */

export type LoadResult<T> =
  { ok: true; data: T } | { ok: false; reason: string };

/** Shown when the API cannot be reached at all (connection refused, reset, DNS). */
export const UNREACHABLE =
  'The service is not reachable right now. Please try again in a moment.';

/** The API's own message when it sent one (GEN-16), else a generic fallback. */
function reasonOf(error: unknown): string {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : UNREACHABLE;
}

/** BLG-03: one page of the author's posts, newest first, drafts and hidden posts included. */
export async function loadMyPosts(
  page: number,
): Promise<LoadResult<Page<MyPostSummary>>> {
  try {
    const api = await serverApi();
    const { data, error } = await api.GET('/api/posts/mine', {
      params: { query: { page } },
    });
    if (!data) return { ok: false, reason: reasonOf(error) };
    return {
      ok: true,
      data: {
        items: data.items ?? [],
        page: data.page,
        limit: data.limit,
        total: data.total,
        totalPages: data.totalPages,
      },
    };
  } catch {
    return { ok: false, reason: UNREACHABLE };
  }
}

export type MyPostResult =
  { ok: true; data: MyPost } | { ok: false; notFound: boolean; reason: string };

/**
 * BLG-04: one of the author's posts with its body and photos, whatever its status. Another user's
 * post and an unknown id are "not found". Memoised per request, so the metadata and the page share
 * one API call.
 */
export const loadMyPost = cache(async (id: string): Promise<MyPostResult> => {
  try {
    const api = await serverApi();
    const { data, error, response } = await api.GET('/api/posts/mine/{id}', {
      params: { path: { id } },
    });
    if (data) return { ok: true, data };
    return {
      ok: false,
      notFound: [400, 403, 404].includes(response.status),
      reason: reasonOf(error),
    };
  } catch {
    return { ok: false, notFound: false, reason: UNREACHABLE };
  }
});
