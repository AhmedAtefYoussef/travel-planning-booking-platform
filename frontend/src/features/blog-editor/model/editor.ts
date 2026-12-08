import type { Schemas } from '@/shared/api/types';

export type MyPost = Schemas['PostDto'];
export type MyPostSummary = Schemas['PostSummaryDto'];
export type PostStatus = MyPost['status'];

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
