import 'server-only';
import { cache } from 'react';
import { serverApi } from '@/shared/api/server';
import type { Page, Schemas } from '@/shared/api/types';
import type { Currency } from '../model/activity-form';
import type { City } from '../model/day-plan';
import type { Itinerary } from '../model/days';
import { fetchAllPages, toPage } from '../model/reference-data';

export type ItinerarySummary = Schemas['ItinerarySummaryDto'];
export type Country = Schemas['CountryDto'];

export type LoadResult<T> =
  { ok: true; data: T } | { ok: false; reason: string };

/** Shown when the API cannot be reached at all (connection refused, reset, DNS). */
export const UNREACHABLE =
  'The service is not reachable right now. Please try again in a moment.';

/** The API's own message when it sent one (GEN-16: understandable errors), else a generic fallback. */
export function reasonOf(error: unknown, fallback: string): string {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : fallback;
}

/**
 * ITN-03: one page of the signed-in traveller's itineraries, most recently updated first (the API
 * sorts by updatedAt). Called per request with the visitor's cookies; never cached.
 */
export async function loadMyItineraries(
  page: number,
): Promise<LoadResult<Page<ItinerarySummary>>> {
  try {
    const api = await serverApi();
    const { data, error } = await api.GET('/api/itineraries', {
      params: { query: { page } },
    });
    return data
      ? { ok: true, data: toPage(data) }
      : { ok: false, reason: reasonOf(error, UNREACHABLE) };
  } catch {
    return { ok: false, reason: UNREACHABLE };
  }
}

export type ItineraryResult =
  | { ok: true; data: Itinerary }
  | { ok: false; notFound: boolean; reason: string };

/**
 * ITN-03: one of the traveller's own itineraries with its days, activities and city groups. Someone
 * else's private itinerary, an unknown id and a malformed id are all "not found" (ACC-11). Memoised
 * per request, so generateMetadata and the page share one API call.
 */
export const loadMyItinerary = cache(
  async (id: string): Promise<ItineraryResult> => {
    try {
      const api = await serverApi();
      const { data, error, response } = await api.GET('/api/itineraries/{id}', {
        params: { path: { id } },
      });
      if (data) return { ok: true, data };
      return {
        ok: false,
        notFound: response.status === 404 || response.status === 400,
        reason: reasonOf(error, UNREACHABLE),
      };
    } catch {
      return { ok: false, notFound: false, reason: UNREACHABLE };
    }
  },
);

/**
 * Every country of the reference dataset (Countries.csv), for showing names and for pickers. The
 * list is public; a failure yields an empty list so pages fall back to showing country codes.
 */
export const loadCountries = cache(async (): Promise<Country[]> => {
  try {
    const api = await serverApi();
    return await fetchAllPages(
      async (page) =>
        (await api.GET('/api/countries', { params: { query: { page } } })).data,
    );
  } catch {
    return [];
  }
});

/**
 * ITN-05: the predefined cities (Cities.csv, shared with hotels and airports) of the given countries,
 * for the day city picker. A country whose list fails to load contributes no cities.
 */
export const loadCitiesFor = cache(
  async (countryCodes: readonly string[]): Promise<City[]> => {
    try {
      const api = await serverApi();
      const lists = await Promise.all(
        countryCodes.map((countryCode) =>
          fetchAllPages(
            async (page) =>
              (
                await api.GET('/api/cities', {
                  params: { query: { countryCode, page } },
                })
              ).data,
          ),
        ),
      );
      return lists.flat();
    } catch {
      return [];
    }
  },
);

/** ITN-10: the supported currencies (code, name, decimals) for activity costs. */
export const loadCurrencies = cache(async (): Promise<Currency[]> => {
  try {
    const api = await serverApi();
    return await fetchAllPages(
      async (page) =>
        (await api.GET('/api/currencies', { params: { query: { page } } }))
          .data,
    );
  } catch {
    return [];
  }
});
