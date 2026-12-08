'use server';

import { updateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { publicItineraryTag } from '../model/public-search';

const OBJECT_ID = /^[0-9a-f]{24}$/;

/**
 * Expires the cached public page of an itinerary after its owner changed it (ITN-20: a Private
 * itinerary disappears from public view at once; ITN-21: the public page shows the latest plan).
 * Also for the admin moderation UI after hiding or restoring an itinerary. It only drops a cache
 * entry (the next visit reads the API, which decides what is public), and only for a signed-in
 * caller, so a guest cannot keep the cache cold by calling it in a loop. Await it before navigating
 * so the change is visible on the next page.
 */
export async function refreshPublicItinerary(id: string): Promise<void> {
  if (!OBJECT_ID.test(id)) return;
  if (!(await cookies()).has('access_token')) return;
  updateTag(publicItineraryTag(id));
}
