import { api, unwrap } from '@/shared/api/client';

/*
 * Browser calls for the author's own posts (BLG-04). Cookies go with every request and no token is
 * handled here (ACC-19). Each call returns the data or throws an ApiError (GEN-02).
 */

/** BLG-04: deletes the post with its comments, likes and photos. */
export async function deletePost(id: string): Promise<void> {
  await unwrap(api.DELETE('/api/posts/{id}', { params: { path: { id } } }));
}
