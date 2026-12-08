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
import { fetchAllPages, toPage, type ApiPage } from '../model/reference-data';
import { toApiError } from '@/shared/api/errors';
import { UNREACHABLE } from '../model/load-result';

export type PublicItinerary = Schemas['PublicItineraryDto'];
export type PublicCountry = Schemas['CountryDto'];

/**
 * How long public data is served before it is read again (ITN-20, ITN-21): an owner's own changes
 * refresh it at once (refreshPublicItinerary); anything else, such as a moderator hiding it from
 * another session, shows within a minute.
 */
export const PUBLIC_CACHE_LIFE = { stale: 60, revalidate: 60, expire: 3600 };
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
 * refreshPublicItinerary), and otherwise within a minute (PUBLIC_CACHE_LIFE). Private, hidden and unknown itineraries
 * are "not found" (cached too, and refreshed the same way when the owner makes one public).
 * A failure to reach the API throws, so it is shown by the error page and never cached.
 */
export async function getPublicItinerary(
  id: string,
): Promise<PublicItineraryResult> {
  'use cache';
  cacheTag(publicItineraryTag(id));
  cacheLife(PUBLIC_CACHE_LIFE);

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
    const { data, error, response } = await publicApi().GET(
      '/api/itineraries/public/search',
      { params: { query: toSearchQuery(search) } },
    );
    if (response.ok && data) return { ok: true, data: toPage(data) };
    // The API answered: show its message (or a generic one) and its per-field messages.
    const failure = toApiError(response, error);
    return {
      ok: false,
      reason: failure.message,
      fieldErrors: { ...failure.fieldErrors },
    };
  } catch {
    return { ok: false, reason: UNREACHABLE, fieldErrors: {} };
  }
}

/**
 * Reads every page of a reference list without cookies; any failed page throws, so a cached caller
 * never stores a silently shortened (or empty) list.
 */
async function allPagesOf<T>(
  path: '/api/cities' | '/api/countries',
): Promise<T[]> {
  const api = publicApi();
  return fetchAllPages(async (page) => {
    const { data, response } = await api.GET(path, {
      params: { query: { page } },
    });
    if (!response.ok || !data) throw new Error(`GET ${path} failed`);
    return data as unknown as ApiPage<T>;
  });
}

/**
 * Every city of the reference dataset, for the search filter and for city names on cards. Cached
 * for days (Cities.csv rarely changes); a failure throws and is not cached, and the caller shows
 * city ids instead.
 */
export async function loadAllCities(): Promise<City[]> {
  'use cache';
  cacheLife('days');
  return allPagesOf<City>('/api/cities');
}

/**
 * Every country, without the visitor's cookies, so the cached public itinerary page can use it.
 * Cached for days; a failure throws and is not cached.
 */
export async function loadPublicCountries(): Promise<PublicCountry[]> {
  'use cache';
  cacheLife('days');
  return allPagesOf<PublicCountry>('/api/countries');
}
