import 'server-only';
import { cache } from 'react';
import { serverApi } from '@/shared/api/server';
import type { Page, Schemas } from '@/shared/api/types';
import type { Currency } from '../model/activity-form';
import type { City } from '../model/day-plan';
import type { Itinerary } from '../model/days';
import {
  toItemResult,
  toLoadResult,
  unreachable,
  type ItemResult,
  type LoadResult,
} from '../model/load-result';
import { fetchAllPages, toPage } from '../model/reference-data';

export type ItinerarySummary = Schemas['ItinerarySummaryDto'];
export type Country = Schemas['CountryDto'];

export { UNREACHABLE, type LoadResult } from '../model/load-result';

/**
 * ITN-03: one page of the signed-in traveller's itineraries, most recently updated first (the API
 * sorts by updatedAt). Called per request with the visitor's cookies; never cached.
 */
export async function loadMyItineraries(
  page: number,
): Promise<LoadResult<Page<ItinerarySummary>>> {
  try {
    const api = await serverApi();
    const { data, error, response } = await api.GET('/api/itineraries', {
      params: { query: { page } },
    });
    return toLoadResult(response, data && toPage(data), error);
  } catch {
    return unreachable();
  }
}

export type ItineraryResult = ItemResult<Itinerary>;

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
      return toItemResult(response, data, error);
    } catch {
      return unreachable();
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

/** Shown in the day dialog when the city list could not be loaded (GEN-16). */
export const CITIES_UNAVAILABLE =
  "The city list could not be loaded, so a day's city cannot be chosen right now.";

/**
 * ITN-05: the predefined cities (Cities.csv, shared with hotels and airports) of the given countries,
 * for the day city picker. Any failed page makes the whole result a failure, so the picker never
 * shows a silently shortened list; the day dialog then offers "Try again". Called once per page
 * render, so it is not memoised.
 */
export async function loadCitiesFor(
  countryCodes: readonly string[],
): Promise<LoadResult<City[]>> {
  try {
    const api = await serverApi();
    const lists = await Promise.all(
      countryCodes.map((countryCode) =>
        fetchAllPages(async (page) => {
          const { data, response } = await api.GET('/api/cities', {
            params: { query: { countryCode, page } },
          });
          if (!response.ok || !data) throw new Error(CITIES_UNAVAILABLE);
          return data;
        }),
      ),
    );
    return { ok: true, data: lists.flat() };
  } catch {
    return { ok: false, reason: CITIES_UNAVAILABLE };
  }
}

/** Shown in the activity form when the currency list could not be loaded (GEN-16). */
export const CURRENCIES_UNAVAILABLE =
  'The currency list could not be loaded, so costs cannot be added or changed right now. Reload the page to try again.';

/**
 * ITN-10: the supported currencies (code, name, decimals) for activity costs. A failure is reported,
 * never an empty list: without a currency's decimals an amount cannot be converted to minor units.
 * Memoised per request (it takes no arguments).
 */
export const loadCurrencies = cache(
  async (): Promise<LoadResult<Currency[]>> => {
    try {
      const api = await serverApi();
      const data = await fetchAllPages(async (page) => {
        const { data, response } = await api.GET('/api/currencies', {
          params: { query: { page } },
        });
        if (!response.ok || !data) throw new Error(CURRENCIES_UNAVAILABLE);
        return data;
      });
      return { ok: true, data };
    } catch {
      return { ok: false, reason: CURRENCIES_UNAVAILABLE };
    }
  },
);
