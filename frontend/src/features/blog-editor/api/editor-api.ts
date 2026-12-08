import { api, unwrap } from '@/shared/api/client';
import type { Schemas } from '@/shared/api/types';
import type { MyPost, PostStatus } from '../model/editor';

/*
 * Browser calls for the author's own posts (BLG-01, BLG-04, BLG-08). Cookies go with every
 * request and no token is handled here (ACC-19). Each call returns the data or throws an ApiError
 * whose fieldErrors the forms place on their inputs (GEN-02).
 */

export type NewPost = {
  title: string;
  body: string;
  tags: string[];
  status: PostStatus;
};

/** BLG-01: creates the post as a draft or published. */
export function createPost(post: NewPost): Promise<MyPost> {
  return unwrap(api.POST('/api/posts', { body: post }));
}

/** BLG-04 / BLG-08: changes some fields; tags replace the current list. */
export function updatePost(
  id: string,
  changes: Schemas['UpdatePostDto'],
): Promise<MyPost> {
  return unwrap(
    api.PATCH('/api/posts/{id}', {
      params: { path: { id } },
      body: changes,
    }),
  );
}

/** BLG-04: deletes the post with its comments, likes and photos. */
export async function deletePost(id: string): Promise<void> {
  await unwrap(api.DELETE('/api/posts/{id}', { params: { path: { id } } }));
}
