import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import createClient from 'openapi-fetch';
import { readServerEnv } from '@/shared/config/env';
import type { Page, paths, Schemas } from '@/shared/api/types';
import type { City } from '../model/day-plan';
import {
  publicItineraryTag,
  toSearchQuery,
  type PublicSearch,
} from '../model/public-search';
import { fetchAllPages, toPage } from '../model/reference-data';
import { reasonOf, UNREACHABLE } from './itineraries.server';

export type PublicItinerary = Schemas['PublicItineraryDto'];
export type PublicItinerarySummary = Schemas['PublicItinerarySummaryDto'];

/**
 * An API client without the visitor's cookies: public data is the same for everyone, so it can be
 * cached and shared (the API serves these endpoints to guests).
 */
function publicApi() {
  return createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
}

export type PublicItineraryResult =
  { found: true; data: PublicItinerary } | { found: false };

/**
 * ITN-21: one public itinerary, read-only. Rendering (brief section 9): cached like ISR. The entry
 * is tagged per itinerary and refreshed on demand whenever its owner changes it (updateTag from
 * refreshPublicItinerary), and otherwise every few minutes. Private, hidden and unknown itineraries
 * are "not found" (cached too, and refreshed the same way when the owner makes one public).
 * A failure to reach the API throws, so it is shown by the error page and never cached.
 */
export async function getPublicItinerary(
  id: string,
): Promise<PublicItineraryResult> {
  'use cache';
  cacheTag(publicItineraryTag(id));
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  const { data, response } = await publicApi().GET(
    '/api/itineraries/public/{id}',
    { params: { path: { id } } },
  );
  if (data) return { found: true, data };
  if (response.status === 404 || response.status === 400)
    return { found: false };
  throw new Error(
    `GET /api/itineraries/public/${id} failed with ${response.status}`,
  );
}

export type SearchResult =
  | { ok: true; data: Page<PublicItinerarySummary> }
  | { ok: false; reason: string; fieldErrors: Record<string, string> };

/**
 * ITN-21: one page of public itineraries matching the filters, most recently updated first. Rendered
 * per request (dynamic SSR), so a newly published itinerary appears at once.
 */
export async function searchPublicItineraries(
  search: PublicSearch,
): Promise<SearchResult> {
  try {
    const { data, error } = await publicApi().GET(
      '/api/itineraries/public/search',
      { params: { query: toSearchQuery(search) } },
    );
    if (data) return { ok: true, data: toPage(data) };
    const fieldErrors: Record<string, string> = {};
    if (error && typeof error === 'object' && 'fieldErrors' in error)
      for (const fe of (error.fieldErrors ?? []) as {
        field: string;
        message: string;
      }[])
        fieldErrors[fe.field] ??= fe.message;
    return { ok: false, reason: reasonOf(error, UNREACHABLE), fieldErrors };
  } catch {
    return { ok: false, reason: UNREACHABLE, fieldErrors: {} };
  }
}

/** Every city of the reference dataset, for the search filter and for city names on cards. */
export async function loadAllCities(): Promise<City[]> {
  'use cache';
  cacheLife('days');
  try {
    const api = publicApi();
    return await fetchAllPages(
      async (page) =>
        (await api.GET('/api/cities', { params: { query: { page } } })).data,
    );
  } catch {
    return [];
  }
}
