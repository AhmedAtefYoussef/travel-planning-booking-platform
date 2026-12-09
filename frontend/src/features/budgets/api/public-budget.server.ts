import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import createClient from 'openapi-fetch';
import { readServerEnv } from '@/shared/config/env';
import {
  PUBLIC_CACHE_LIFE,
  publicItineraryTag,
} from '@/features/itineraries/server';
import type { paths } from '@/shared/api/types';
import type { BudgetSummary, Currency } from './budgets.server';

/** Safety stop for the paged currency list (10 per page, GEN-05). */
const MAX_CURRENCY_PAGES = 20;

/** An API client without the visitor's cookies: the same cached answer for every visitor. */
function publicApi() {
  return createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
}

/**
 * ITN-18 / ITN-21: the budget of a public itinerary converted to the platform currency, with the
 * date of the exchange rates, for the cached public page. Fetched without cookies and tagged with the
 * itinerary's cache tag, so the owner's budget changes expire it together with the page. A failure
 * (including 503 when no exchange rate was ever cached) throws and is never cached.
 */
export async function getPublicBudgetSummary(
  id: string,
): Promise<BudgetSummary> {
  'use cache';
  cacheTag(publicItineraryTag(id));
  cacheLife(PUBLIC_CACHE_LIFE);

  const { data, response } = await publicApi().GET(
    '/api/itineraries/public/{id}/budget-summary',
    { params: { path: { id }, query: {} } },
  );
  if (data) return data;
  throw new Error(
    `GET /api/itineraries/public/${id}/budget-summary failed with ${response.status}`,
  );
}

/**
 * The supported currencies (GEN-12) for the public page's currency picker, without cookies. Cached
 * for days; a failure throws and is not cached (the picker then offers only the shown currency).
 */
export async function loadPublicCurrencies(): Promise<Currency[]> {
  'use cache';
  cacheLife('days');

  const api = publicApi();
  const currencies: Currency[] = [];
  for (let page = 1; page <= MAX_CURRENCY_PAGES; page++) {
    const { data, response } = await api.GET('/api/currencies', {
      params: { query: { page } },
    });
    if (!response.ok || !data) throw new Error('GET /api/currencies failed');
    const items = data.items ?? [];
    currencies.push(...items);
    if (items.length === 0 || page >= data.totalPages) break;
  }
  return currencies;
}
