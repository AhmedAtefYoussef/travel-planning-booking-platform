import { ROUTES } from '@/shared/config/routes';

/** The budget page of one of the traveller's itineraries (FE-13), optionally in a chosen currency. */
export function budgetPath(itineraryId: string, currency?: string): string {
  const path = `${ROUTES.myItineraries}/${encodeURIComponent(itineraryId)}/budget`;
  return currency ? `${path}?currency=${encodeURIComponent(currency)}` : path;
}
