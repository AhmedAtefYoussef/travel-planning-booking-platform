import { api, unwrap } from '@/shared/api/client';
import type { Itinerary } from '../model/days';
import type {
  CreateItineraryBody,
  UpdateItineraryBody,
} from '../model/itinerary-form';

/**
 * Browser calls for the owner's itineraries. They go same-origin to /api (rewritten to the API) with
 * the httpOnly session cookies (ACC-19); failures throw an ApiError with the API's fieldErrors.
 */

/** ITN-01: creates an itinerary (Private unless `visibility` says otherwise). */
export function createItinerary(body: CreateItineraryBody): Promise<Itinerary> {
  return unwrap(api.POST('/api/itineraries', { body }));
}

/** ITN-01 / ITN-20: changes title, countries, start date or visibility; returns the whole itinerary. */
export function updateItinerary(
  id: string,
  body: UpdateItineraryBody,
): Promise<Itinerary> {
  return unwrap(
    api.PATCH('/api/itineraries/{id}', { params: { path: { id } }, body }),
  );
}

/** ITN-01: deletes the itinerary with its days and activities (clones others made stay). */
export async function deleteItinerary(id: string): Promise<void> {
  await unwrap(
    api.DELETE('/api/itineraries/{id}', { params: { path: { id } } }),
  );
}
