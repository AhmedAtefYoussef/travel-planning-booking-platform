import { ROUTES } from '@/shared/config/routes';

/** The public page of one published post (BLG-02). */
export function postPath(id: string): string {
  return `${ROUTES.blog}/${encodeURIComponent(id)}`;
}

/** A page of the /blog listing (BLG-02); page 1 keeps the bare path as the canonical URL. */
export function blogHref(page = 1): string {
  return page > 1 ? `${ROUTES.blog}?page=${page}` : ROUTES.blog;
}

/** Cache tag for one post's cached page data, so later edits can revalidate exactly that post. */
export function postCacheTag(id: string): string {
  return `post:${id}`;
}
