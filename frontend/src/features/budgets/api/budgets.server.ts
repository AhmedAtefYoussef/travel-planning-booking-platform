import 'server-only';
import { cache } from 'react';
import { toApiError } from '@/shared/api/errors';
import { serverApi } from '@/shared/api/server';
import type { Page, Schemas } from '@/shared/api/types';
import type { BudgetEntry } from '../model/entries';
import { linkableBookings, type LinkableBooking } from '../model/links';
import type { TransportCost } from '../model/transport';

export type BudgetSummary = Schemas['BudgetSummaryDto'];
export type Currency = Schemas['CurrencyDto'];

/** Safety stop for the paged currency list (10 per page, GEN-05). */
const MAX_CURRENCY_PAGES = 20;

/**
 * ITN-14 / ITN-18: the itinerary's budget totals (entries, activity costs and intercity transport)
 * converted to one currency: `currency`, else the user's preferred currency (ACC-09). Per request
 * with the visitor's cookies; never cached. Someone else's itinerary, an unknown id and a malformed
 * id are null ("not found", ACC-11). Any other failure (including 503 when no exchange rate was ever
 * cached) throws, so the route's error boundary shows it with Retry (GEN-16).
 */
export async function loadBudgetSummary(
  itineraryId: string,
  currency?: string,
): Promise<BudgetSummary | null> {
  const api = await serverApi();
  const { data, error, response } = await api.GET(
    '/api/itineraries/{id}/budget-summary',
    {
      params: {
        path: { id: itineraryId },
        query: currency ? { currency } : {},
      },
    },
  );
  if (data) return data;
  const failure = toApiError(response, error);
  if (failure.status === 404 || failure.code === 'INVALID_ID') return null;
  throw failure;
}

/**
 * ITN-14: one page (10, oldest first) of the itinerary's budget entries, with their ids for editing
 * and deleting. Per request with the visitor's cookies. Fails the same way as the summary.
 */
export async function loadBudgetEntries(
  itineraryId: string,
  page: number,
): Promise<Page<BudgetEntry> | null> {
  const api = await serverApi();
  const { data, error, response } = await api.GET(
    '/api/itineraries/{id}/budgets',
    { params: { path: { id: itineraryId }, query: { page } } },
  );
  if (data) return { ...data, items: data.items ?? [] };
  const failure = toApiError(response, error);
  if (failure.status === 404 || failure.code === 'INVALID_ID') return null;
  throw failure;
}

/**
 * ITN-16: one page (10, oldest first) of the itinerary's intercity transport costs, with their ids.
 * Fails the same way as the summary.
 */
export async function loadTransportCosts(
  itineraryId: string,
  page: number,
): Promise<Page<TransportCost> | null> {
  const api = await serverApi();
  const { data, error, response } = await api.GET(
    '/api/itineraries/{id}/transport-costs',
    { params: { path: { id: itineraryId }, query: { page } } },
  );
  if (data) return { ...data, items: data.items ?? [] };
  const failure = toApiError(response, error);
  if (failure.status === 404 || failure.code === 'INVALID_ID') return null;
  throw failure;
}

/**
 * The supported currencies (GEN-12), for the currency picker. Public reference data; a failure
 * yields an empty list, and the page then offers only the currency already shown.
 */
export const loadCurrencies = cache(async (): Promise<Currency[]> => {
  const currencies: Currency[] = [];
  try {
    const api = await serverApi();
    for (let page = 1; page <= MAX_CURRENCY_PAGES; page++) {
      const { data } = await api.GET('/api/currencies', {
        params: { query: { page } },
      });
      const items = data?.items ?? [];
      currencies.push(...items);
      if (!data || items.length === 0 || page >= data.totalPages) break;
    }
  } catch {
    // Reference data only: fall back to what was loaded.
  }
  return currencies;
});

/**
 * ITN-27: the traveller's bookings that can be linked to an itinerary day: the first page of their
 * upcoming and past flights and hotels (10 each, GEN-05), Confirmed or Completed only. Optional on
 * the budget page: when the lists cannot be read, the picker explains it and the rest still works.
 */
export async function loadLinkableBookings(): Promise<
  LinkableBooking[] | null
> {
  try {
    const api = await serverApi();
    const groups = ['UPCOMING', 'PAST'] as const;
    const [flights, hotels] = await Promise.all([
      Promise.all(
        groups.map((group) =>
          api.GET('/api/flight-bookings', { params: { query: { group } } }),
        ),
      ),
      Promise.all(
        groups.map((group) =>
          api.GET('/api/hotel-bookings', { params: { query: { group } } }),
        ),
      ),
    ]);
    if ([...flights, ...hotels].some((result) => !result.data)) return null;
    return linkableBookings(
      flights.flatMap((result) => result.data?.items ?? []),
      hotels.flatMap((result) => result.data?.items ?? []),
    );
  } catch {
    return null;
  }
}
