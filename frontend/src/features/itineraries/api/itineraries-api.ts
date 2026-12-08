import { api, unwrap } from '@/shared/api/client';
import type { AddDayBody, MoveDayBody, UpdateDayBody } from '../model/day-plan';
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

/** ITN-05: appends a day (city required, notes optional); returns the renumbered itinerary. */
export function addDay(id: string, body: AddDayBody): Promise<Itinerary> {
  return unwrap(
    api.POST('/api/itineraries/{id}/days', { params: { path: { id } }, body }),
  );
}

/** ITN-05 / ITN-09: changes a day's city or notes; city groups follow. */
export function updateDay(
  id: string,
  dayId: string,
  body: UpdateDayBody,
): Promise<Itinerary> {
  return unwrap(
    api.PATCH('/api/itineraries/{id}/days/{dayId}', {
      params: { path: { id, dayId } },
      body,
    }),
  );
}

/** ITN-07: deletes a day with its activities; later days move up and their dates follow. */
export function deleteDay(id: string, dayId: string): Promise<Itinerary> {
  return unwrap(
    api.DELETE('/api/itineraries/{id}/days/{dayId}', {
      params: { path: { id, dayId } },
    }),
  );
}

/** ITN-08: moves one day to a 1-based position; days are renumbered and regrouped. */
export function moveDay(id: string, body: MoveDayBody): Promise<Itinerary> {
  return unwrap(
    api.PATCH('/api/itineraries/{id}/days/reorder', {
      params: { path: { id } },
      body,
    }),
  );
}
