import { api, unwrap } from '@/shared/api/client';
import type { Page, Schemas } from '@/shared/api/types';
import type { MyItineraryOption, MyPost, PostStatus } from '../model/editor';

/*
 * Browser calls for the author's own posts (BLG-01, BLG-04, BLG-08, BLG-10). Cookies go with every
 * request and no token is handled here (ACC-19). Each call returns the data or throws an ApiError
 * whose fieldErrors the forms place on their inputs (GEN-02).
 */

export type NewPost = {
  title: string;
  body: string;
  tags: string[];
  status: PostStatus;
  images: File[];
};

/** FormData is sent as it is: the browser sets the multipart boundary itself. */
const asFormData = (body: unknown) => body as FormData;

/**
 * BLG-01: creates the post as a draft or published. Photos chosen in the form go in the same request
 * (multipart), so a refused photo creates nothing (GEN-08).
 */
export function createPost(post: NewPost): Promise<MyPost> {
  if (post.images.length === 0) {
    const { title, body, tags, status } = post;
    return unwrap(
      api.POST('/api/posts', { body: { title, body, tags, status } }),
    );
  }
  const form = new FormData();
  form.append('title', post.title);
  form.append('body', post.body);
  form.append('status', post.status);
  for (const tag of post.tags) form.append('tags', tag);
  for (const file of post.images) form.append('images', file);
  return unwrap(
    api.POST('/api/posts', {
      body: form as never,
      bodySerializer: asFormData,
    }),
  );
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

/**
 * BLG-13: attaches one of the author's itineraries to the post, or detaches it with null. Readers see
 * the card only while the itinerary is public.
 */
export function attachItinerary(
  id: string,
  itineraryId: string | null,
): Promise<MyPost> {
  return unwrap(
    api.PATCH('/api/posts/{id}/itinerary', {
      params: { path: { id } },
      body: { itineraryId },
    }),
  );
}

/** ITN-03: one page (10) of the author's own itineraries, most recently updated first. */
export async function listMyItineraries(
  page: number,
): Promise<Page<MyItineraryOption>> {
  const data = await unwrap(
    api.GET('/api/itineraries', { params: { query: { page } } }),
  );
  return { ...data, items: data.items ?? [] };
}

/** BLG-04: deletes the post with its comments, likes and photos. */
export async function deletePost(id: string): Promise<void> {
  await unwrap(api.DELETE('/api/posts/{id}', { params: { path: { id } } }));
}

/** BLG-10 / GEN-08: uploads 1-5 photos to the post; returns the post with the new image URLs. */
export function uploadImages(id: string, files: File[]): Promise<MyPost> {
  const form = new FormData();
  for (const file of files) form.append('images', file);
  return unwrap(
    api.POST('/api/posts/{id}/images', {
      params: { path: { id } },
      body: form as never,
      bodySerializer: asFormData,
    }),
  );
}

/** BLG-10: removes one photo from the post (its file is deleted too). */
export function removeImage(id: string, imageId: string): Promise<MyPost> {
  return unwrap(
    api.DELETE('/api/posts/{id}/images/{imageId}', {
      params: { path: { id, imageId } },
    }),
  );
}
