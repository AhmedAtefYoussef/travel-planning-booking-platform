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
