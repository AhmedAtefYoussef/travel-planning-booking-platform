import { api, unwrap } from '@/shared/api/client';
import { refreshSession } from '@/shared/api/refresh';
import type { Page } from '@/shared/api/types';
import type { Comment, LikeState, ReportTarget } from '../model/interactions';

/** BLG-05: one page (10, oldest first) of a published post's visible comments. Public. */
export async function listComments(
  postId: string,
  page: number,
): Promise<Page<Comment>> {
  const data = await unwrap(
    api.GET('/api/posts/{id}/comments', {
      params: { path: { id: postId }, query: { page } },
    }),
  );
  return { ...data, items: data.items ?? [] };
}

/** BLG-05: posts a comment (1-500 characters after trimming). */
export function addComment(postId: string, body: string): Promise<Comment> {
  return unwrap(
    api.POST('/api/posts/{id}/comments', {
      params: { path: { id: postId } },
      body: { body },
    }),
  );
}

/** BLG-07: changes the text of the caller's own comment. */
export function updateComment(id: string, body: string): Promise<Comment> {
  return unwrap(
    api.PATCH('/api/comments/{id}', {
      params: { path: { id } },
      body: { body },
    }),
  );
}

/** BLG-07: deletes the caller's own comment. */
export async function deleteComment(id: string): Promise<void> {
  await unwrap(api.DELETE('/api/comments/{id}', { params: { path: { id } } }));
}

/**
 * BLG-06: the live like count and whether the signed-in caller likes the post (`likedByMe`), read in
 * the browser. The post page itself is cached without cookies (ISR), so neither is in its HTML. The
 * public endpoint answers an expired access cookie with the guest view (likedByMe false, no 401 to
 * trigger the client's refresh-and-retry), so the session is refreshed first: a signed-in user's
 * like is never shown as "not liked". Pass `refresh: false` to skip that when the session was
 * just used.
 */
export async function getLikeStatus(
  postId: string,
  { refresh = true }: { refresh?: boolean } = {},
): Promise<{ liked: boolean; likeCount: number }> {
  if (refresh) await refreshSession();
  const post = await unwrap(
    api.GET('/api/posts/{id}', { params: { path: { id: postId } } }),
  );
  return { liked: post.likedByMe, likeCount: post.likeCount };
}

/** BLG-06: likes a post once; a second like is 409 ALREADY_LIKED. */
export function likePost(postId: string): Promise<LikeState> {
  return unwrap(
    api.POST('/api/posts/{id}/like', { params: { path: { id: postId } } }),
  );
}

/** BLG-06: removes the caller's like; 404 when there was none. */
export function unlikePost(postId: string): Promise<LikeState> {
  return unwrap(
    api.DELETE('/api/posts/{id}/like', { params: { path: { id: postId } } }),
  );
}

/** GEN-09: reports a post or comment once, with a reason for the admins (GEN-10). */
export async function reportContent(
  targetType: ReportTarget,
  targetId: string,
  reason: string,
): Promise<void> {
  await unwrap(
    api.POST('/api/reports', { body: { targetType, targetId, reason } }),
  );
}
