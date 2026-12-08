import 'server-only';
import { toApiError } from '@/shared/api/errors';
import { serverApi } from '@/shared/api/server';
import type { Schemas } from '@/shared/api/types';
import {
  toFlightsApiQuery,
  toHotelsApiQuery,
  type FlightsQuery,
  type HotelsQuery,
} from '../model/itinerary-search';
import { UNREACHABLE } from '../model/load-result';

export type ItineraryHotels = Schemas['ItineraryHotelsDto'];
export type ItineraryFlights = Schemas['ItineraryFlightsDto'];
export type HotelItem = Schemas['HotelSearchResultItemDto'];
export type FlightItem = Schemas['FlightResultItemDto'];

/**
 * A search from an itinerary: the results, or why there are none. The API's per-field messages are
 * kept so the form can show them next to its inputs (GEN-02). A missing, malformed or foreign
 * itinerary is "not found" (ACC-11), whatever the status.
 */
export type SearchResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      notFound: boolean;
      reason: string;
      fieldErrors: Record<string, string>;
    };

function failure<T>(response: Response, error: unknown): SearchResult<T> {
  const apiError = toApiError(response, error);
  // A 400 for the itinerary id itself is "not found"; a 400 about the search inputs is shown.
  const aboutInputs = response.status === 400 && apiError.hasFieldErrors();
  return {
    ok: false,
    notFound:
      [403, 404].includes(response.status) ||
      (response.status === 400 && !aboutInputs),
    reason: apiError.message,
    fieldErrors: { ...apiError.fieldErrors },
  };
}

/**
 * ITN-25: hotels for one city group of the owner's itinerary, for the group's dates (check-in = its
 * first day, check-out = the day after its last day), reusing the hotel search (HTL-11).
 */
export async function loadItineraryHotels(
  id: string,
  query: HotelsQuery,
): Promise<SearchResult<ItineraryHotels>> {
  try {
    const api = await serverApi();
    const { data, error, response } = await api.GET(
      '/api/itineraries/{id}/hotels',
      { params: { path: { id }, query: toHotelsApiQuery(query) } },
    );
    if (response.ok && data) return { ok: true, data };
    return failure(response, error);
  } catch {
    return { ok: false, notFound: false, reason: UNREACHABLE, fieldErrors: {} };
  }
}

/**
 * ITN-26: one-way or round-trip flights from the chosen origin to any airport in the city of the
 * itinerary's first day; the dates default to the first and last day (FLT-11, FLT-12).
 */
export async function loadItineraryFlights(
  id: string,
  query: FlightsQuery & { origin: string },
): Promise<SearchResult<ItineraryFlights>> {
  try {
    const api = await serverApi();
    const { data, error, response } = await api.GET(
      '/api/itineraries/{id}/flights',
      {
        params: {
          path: { id },
          query: { ...toFlightsApiQuery(query), origin: query.origin },
        },
      },
    );
    if (response.ok && data) return { ok: true, data };
    return failure(response, error);
  } catch {
    return { ok: false, notFound: false, reason: UNREACHABLE, fieldErrors: {} };
  }
}
