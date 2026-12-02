'use server';

import { updateTag } from 'next/cache';
import { publicItineraryTag } from '../model/public-search';

const OBJECT_ID = /^[0-9a-f]{24}$/;

/**
 * Expires the cached public page of an itinerary after its owner changed it (ITN-20: a Private
 * itinerary disappears from public view at once; ITN-21: the public page shows the latest plan).
 * It only drops a cache entry, so it is safe for anyone to call; the next visit reads the API,
 * which decides what is public.
 */
export async function refreshPublicItinerary(id: string): Promise<void> {
  if (OBJECT_ID.test(id)) updateTag(publicItineraryTag(id));
}
