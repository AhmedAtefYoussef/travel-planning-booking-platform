import { ROUTES } from '@/shared/config/routes';

/**
 * The budget page of one of the traveller's itineraries (FE-13), optionally in a chosen currency
 * and on a page of its entry list and of its transport list (page 1 is left out).
 */
export function budgetPath(
  itineraryId: string,
  currency?: string,
  page = 1,
  transportPage = 1,
): string {
  const path = `${ROUTES.myItineraries}/${encodeURIComponent(itineraryId)}/budget`;
  const query = new URLSearchParams();
  if (currency) query.set('currency', currency);
  if (page > 1) query.set('page', String(page));
  if (transportPage > 1) query.set('transportPage', String(transportPage));
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}
