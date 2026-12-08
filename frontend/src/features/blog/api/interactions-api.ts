import { api, unwrap } from '@/shared/api/client';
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
 * BLG-06: the post's current like count, read live in the browser. The post page itself is cached
 * for up to a minute (ISR), so its count can be behind.
 */
export async function getLikeCount(postId: string): Promise<number> {
  const post = await unwrap(
    api.GET('/api/posts/{id}', { params: { path: { id: postId } } }),
  );
  return post.likeCount;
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
