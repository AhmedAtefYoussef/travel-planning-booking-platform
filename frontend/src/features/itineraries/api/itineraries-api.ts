import { api, unwrap } from '@/shared/api/client';
import { downloadFile } from '@/shared/api/download';
import type { AddDayBody, MoveDayBody, UpdateDayBody } from '../model/day-plan';
import type {
  CreateActivityBody,
  UpdateActivityBody,
} from '../model/activity-form';
import type { Activity, Itinerary } from '../model/days';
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

/** ITN-03: the owner's itinerary as it is now (activity changes return only the activity). */
export function getItinerary(id: string): Promise<Itinerary> {
  return unwrap(api.GET('/api/itineraries/{id}', { params: { path: { id } } }));
}

/** ITN-10: adds an activity to a day. */
export function createActivity(
  id: string,
  dayId: string,
  body: CreateActivityBody,
): Promise<Activity> {
  return unwrap(
    api.POST('/api/itineraries/{id}/days/{dayId}/activities', {
      params: { path: { id, dayId } },
      body,
    }),
  );
}

/** ITN-10: changes an activity (removeTime / removeCost clear the optional fields). */
export function updateActivity(
  activityId: string,
  body: UpdateActivityBody,
): Promise<Activity> {
  return unwrap(
    api.PATCH('/api/activities/{id}', {
      params: { path: { id: activityId } },
      body,
    }),
  );
}

/** ITN-10: deletes an activity with its photos. */
export async function deleteActivity(activityId: string): Promise<void> {
  await unwrap(
    api.DELETE('/api/activities/{id}', {
      params: { path: { id: activityId } },
    }),
  );
}

/**
 * ITN-12 / GEN-08: uploads 1-5 JPG or PNG photos (multipart field "images"). The API refuses the
 * whole batch on any problem, with fieldErrors on "images".
 */
export function uploadActivityImages(
  activityId: string,
  files: readonly File[],
): Promise<Activity> {
  const form = new FormData();
  for (const file of files) form.append('images', file);
  return unwrap(
    api.POST('/api/activities/{id}/images', {
      params: { path: { id: activityId } },
      // openapi-fetch types `body` from the schema (images: binary[]) and would JSON-encode it.
      // The placeholder satisfies the type; bodySerializer then sends the real FormData instead,
      // and the browser sets the multipart Content-Type with its boundary.
      body: { images: [] },
      bodySerializer: () => form,
    }),
  );
}

/** ITN-12: removes one photo; `imageId` is the file name of its URL without the extension. */
export function deleteActivityImage(
  activityId: string,
  imageId: string,
): Promise<Activity> {
  return unwrap(
    api.DELETE('/api/activities/{id}/images/{imageId}', {
      params: { path: { id: activityId, imageId } },
    }),
  );
}

/** ITN-21: copies a public itinerary into the caller's own as a Private copy crediting the author. */
export function cloneItinerary(id: string): Promise<Itinerary> {
  return unwrap(
    api.POST('/api/itineraries/{id}/clone', { params: { path: { id } } }),
  );
}

/** ITN-28: downloads the itinerary as a PDF (owner, or anyone for a public one). */
export function downloadItineraryPdf(id: string, title: string): Promise<void> {
  const slug = title
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return downloadFile(
    api.GET('/api/itineraries/{id}/pdf', {
      params: { path: { id } },
      parseAs: 'blob',
    }),
    slug ? `itinerary-${slug}.pdf` : 'itinerary.pdf',
  );
}
