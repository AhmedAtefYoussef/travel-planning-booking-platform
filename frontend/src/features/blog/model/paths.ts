import { ROUTES } from '@/shared/config/routes';

/** The public page of one published post (BLG-02). */
export function postPath(id: string): string {
  return `${ROUTES.blog}/${encodeURIComponent(id)}`;
}

/**
 * A page of the /blog listing (BLG-02) or of its search results (BLG-09). Page 1 keeps the bare
 * path as the canonical URL; the keyword stays in the URL so a result can be shared (GEN-15).
 */
export function blogHref(page = 1, q?: string): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `${ROUTES.blog}?${query}` : ROUTES.blog;
}

/** The page listing the published posts with one tag (BLG-08). */
export function tagPath(tag: string): string {
  return `${ROUTES.blog}/tags/${encodeURIComponent(tag)}`;
}

/** A page of one tag's posts; page 1 keeps the bare path. */
export function tagHref(tag: string, page = 1): string {
  return page > 1 ? `${tagPath(tag)}?page=${page}` : tagPath(tag);
}

/** The public author page (BLG-12). */
export function authorPath(id: string): string {
  return `/authors/${encodeURIComponent(id)}`;
}

/**
 * A page of an author's posts and/or itineraries. Each list has its own page number, so paging one
 * keeps the other where it was.
 */
export function authorHref(
  id: string,
  pages: { posts?: number; itineraries?: number } = {},
): string {
  const params = new URLSearchParams();
  if (pages.posts && pages.posts > 1) params.set('page', String(pages.posts));
  if (pages.itineraries && pages.itineraries > 1) {
    params.set('itinerariesPage', String(pages.itineraries));
  }
  const query = params.toString();
  return query ? `${authorPath(id)}?${query}` : authorPath(id);
}

/** Cache tag for one post's cached page data, so later edits can revalidate exactly that post. */
export function postCacheTag(id: string): string {
  return `post:${id}`;
}

/** Cache tag for one author's cached public page. */
export function authorCacheTag(id: string): string {
  return `author:${id}`;
}

/** The public page of the itinerary attached to a post (BLG-13, ITN-20). */
export function itineraryHref(id: string): string {
  return `${ROUTES.itineraries}/${encodeURIComponent(id)}`;
}
