import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';
import { UPLOAD_LIMITS } from '@/shared/config/upload-limits';

export type MyPost = Schemas['PostDto'];
export type MyPostSummary = Schemas['PostSummaryDto'];
export type PostStatus = MyPost['status'];
/** One of the author's itineraries in the "Attach itinerary" picker (BLG-13, ITN-03). */
export type MyItineraryOption = Schemas['ItinerarySummaryDto'];

/** BLG-13: "Egypt in a week (7 days, Private)", so the author sees what readers will be able to open. */
export function itineraryOptionLabel(
  itinerary: Pick<MyItineraryOption, 'title' | 'dayCount'> & {
    visibility?: MyItineraryOption['visibility'];
  },
): string {
  const days = `${itinerary.dayCount} ${itinerary.dayCount === 1 ? 'day' : 'days'}`;
  const visibility = itinerary.visibility
    ? `, ${itinerary.visibility === 'PUBLIC' ? 'Public' : 'Private'}`
    : '';
  return `${itinerary.title} (${days}${visibility})`;
}

/**
 * The API's limits (BLG-01, BLG-08, GEN-08). The API stays the authority (GEN-13); these only let the
 * form explain a problem before anything is sent.
 */
export const TITLE_MAX = 150;
export const BODY_MAX = 20_000;
export const TAGS_MAX = 5;
export const TAG_MAX = 30;
export const IMAGES_MAX = UPLOAD_LIMITS.maxImages;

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

/**
 * GEN-08 / BLG-10: checks chosen photos before they are sent: JPG or PNG, 5 MB each, and at most 5
 * on the post in all. Returns the problem to show, or null when they can be uploaded.
 */
export function checkImages(
  files: readonly File[],
  alreadyOnPost: number,
): string | null {
  const room = IMAGES_MAX - alreadyOnPost;
  if (files.length > room) {
    return room <= 0
      ? `This post already has ${IMAGES_MAX} photos. Remove one to add another.`
      : `A post can have at most ${IMAGES_MAX} photos. You can add ${room} more.`;
  }
  for (const file of files) {
    if (!(UPLOAD_LIMITS.mimeTypes as readonly string[]).includes(file.type)) {
      return `"${file.name}" is not a JPG or PNG image.`;
    }
    if (file.size > UPLOAD_LIMITS.maxBytes) {
      return `"${file.name}" is larger than 5 MB.`;
    }
  }
  return null;
}

/** The id the API needs to remove a photo: the file name in `/uploads/posts/<id>.png`. */
export function imageIdOf(url: string): string {
  const name = url.split('/').pop() ?? '';
  return name.replace(/\.(png|jpe?g)$/i, '');
}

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
