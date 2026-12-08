import { ROUTES } from '@/shared/config/routes';

/*
 * The author's pages live under /blog/mine (USER only, see PROTECTED_SECTIONS). postPath and
 * postCacheTag match the blog feature's helpers of the same name (BLG-02, #238), which the public
 * post page uses; once that is merged these can be imported from there instead.
 */

export const MY_POSTS_PATH = `${ROUTES.blog}/mine`;
export const NEW_POST_PATH = `${MY_POSTS_PATH}/new`;

/** A page of the author's list (BLG-03); page 1 keeps the bare path. */
export function myPostsHref(page = 1): string {
  return page > 1 ? `${MY_POSTS_PATH}?page=${page}` : MY_POSTS_PATH;
}

/** The editor for one of the author's posts (BLG-04). */
export function editPostPath(id: string): string {
  return `${MY_POSTS_PATH}/${encodeURIComponent(id)}/edit`;
}

/** The public page of a published post (BLG-02). */
export function postPath(id: string): string {
  return `${ROUTES.blog}/${encodeURIComponent(id)}`;
}

/** Cache tag of the public post page's data, so a change can refresh it at once. */
export function postCacheTag(id: string): string {
  return `post:${id}`;
}

/** Upper bound the API accepts for `?page=` (GEN-05); anything else falls back to page 1. */
const MAX_PAGE = 100_000;

/** Reads `?page=`; anything that is not a whole number in 1..MAX_PAGE becomes 1. */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === undefined || !/^\d+$/.test(raw)) return 1;
  const page = Number(raw);
  return page >= 1 && page <= MAX_PAGE ? page : 1;
}

/** A MongoDB ObjectId, the only id shape the API accepts for a post. */
export function isPostId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id);
}
