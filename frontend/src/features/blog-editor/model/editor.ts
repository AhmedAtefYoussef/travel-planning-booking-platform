import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';

export type MyPost = Schemas['PostDto'];
export type MyPostSummary = Schemas['PostSummaryDto'];
export type PostStatus = MyPost['status'];

/**
 * The API's limits (BLG-01, BLG-08). The API stays the authority (GEN-13); these only let the
 * form explain a problem before anything is sent.
 */
export const TITLE_MAX = 150;
export const BODY_MAX = 20_000;
export const TAGS_MAX = 5;
export const TAG_MAX = 30;

/** A tag as the API stores it: trimmed and lowercased (BLG-08). */
export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Adds what the user typed to the tag list (BLG-08). Several tags can be typed at once, separated by
 * commas. Returns the new list, or the reason nothing was added; a repeat is silently ignored, as the
 * API drops repeats too.
 */
export function addTags(
  current: readonly string[],
  typed: string,
): { tags: string[]; error: string | null } {
  const tags = [...current];
  for (const part of typed.split(',')) {
    const tag = normalizeTag(part);
    if (tag === '' || tags.includes(tag)) continue;
    if (tag.length > TAG_MAX) {
      return {
        tags: [...current],
        error: `Keep each tag to ${TAG_MAX} characters or fewer.`,
      };
    }
    if (tags.length >= TAGS_MAX) {
      return {
        tags: [...current],
        error: `A post can have at most ${TAGS_MAX} tags.`,
      };
    }
    tags.push(tag);
  }
  return { tags, error: null };
}

/** The post fields checked before saving (BLG-01, BLG-04, BLG-08). */
export const postSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Give your post a title.')
    .max(TITLE_MAX, `Keep the title to ${TITLE_MAX} characters or fewer.`),
  body: z
    .string()
    .trim()
    .min(1, 'Write something before saving.')
    .max(BODY_MAX, `Keep the post to ${BODY_MAX} characters or fewer.`),
  tags: z
    .array(z.string().max(TAG_MAX))
    .max(TAGS_MAX, `A post can have at most ${TAGS_MAX} tags.`),
});
export type PostValues = z.input<typeof postSchema>;

/** "120 / 150" under a text box, so the limit is visible while typing. */
export function counterText(length: number, max: number): string {
  return `${length.toLocaleString('en')} / ${max.toLocaleString('en')}`;
}

/** The post date in the author's list: published date, or when the draft was started. */
export function postDateLabel(
  post: Pick<MyPostSummary, 'status' | 'publishedAt' | 'createdAt'>,
): string {
  const date = (iso: string) =>
    new Intl.DateTimeFormat('en', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  return post.status === 'PUBLISHED' && post.publishedAt
    ? `Published ${date(post.publishedAt)}`
    : `Started ${date(post.createdAt)}`;
}

/** Whether readers can open the post: published and not hidden by an admin (BLG-02, GEN-10). */
export function isPublic(post: Pick<MyPostSummary, 'status' | 'isHidden'>) {
  return post.status === 'PUBLISHED' && !post.isHidden;
}
