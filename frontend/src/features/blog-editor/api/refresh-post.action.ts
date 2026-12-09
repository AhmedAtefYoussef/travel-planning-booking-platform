'use server';

import { updateTag } from 'next/cache';
import { isPostId, postCacheTag } from '../model/paths';

/**
 * Drops the cached public page data of a post the author just changed (BLG-04, BLG-10), so readers
 * see the edit, the new photos or the deletion at once instead of after the cache expires. It only
 * clears a cache entry and reads no data, so it is safe to call for any post id.
 */
export async function refreshPublicPost(id: string): Promise<void> {
  if (isPostId(id)) updateTag(postCacheTag(id));
}
