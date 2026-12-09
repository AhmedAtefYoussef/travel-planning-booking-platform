import { z } from 'zod';
import { isApiError } from '@/shared/api/errors';
import type { Schemas } from '@/shared/api/types';

export type Comment = Schemas['CommentDto'];
export type LikeState = Schemas['LikeStateDto'];

/** Same limits as the API (1-500 characters after trimming), which stays the authority (GEN-13). */
export const COMMENT_MAX = 500;

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write something before posting.')
    .max(
      COMMENT_MAX,
      `Keep your comment to ${COMMENT_MAX} characters or fewer.`,
    ),
});
export type CommentValues = z.input<typeof commentSchema>;

/** "120 / 500" under a text box, so the limit is visible while typing. */
export function counterText(length: number, max: number): string {
  return `${length} / ${max}`;
}

/**
 * Adds newly loaded or posted comments to the ones on screen, oldest first (BLG-05). A comment that
 * is already shown (e.g. one the user just posted, met again on the next page) is replaced, never
 * listed twice.
 */
export function mergeComments(
  shown: readonly Comment[],
  incoming: readonly Comment[],
): Comment[] {
  const byId = new Map(shown.map((c) => [c.id, c]));
  for (const comment of incoming) byId.set(comment.id, comment);
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
}

/** Whether a comment was changed after it was posted (BLG-07), to show "edited". */
export function wasEdited(comment: Comment): boolean {
  return Date.parse(comment.updatedAt) - Date.parse(comment.createdAt) > 1000;
}

/** True when the API says the caller already liked this post (BLG-06: one like per user). */
export function isAlreadyLiked(error: unknown): boolean {
  return isApiError(error) && error.code === 'ALREADY_LIKED';
}

/** True when the caller had not liked the post they tried to unlike. */
export function isNotLiked(error: unknown): boolean {
  return isApiError(error) && error.status === 404;
}
