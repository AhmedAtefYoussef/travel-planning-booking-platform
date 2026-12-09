import { api, unwrap } from '@/shared/api/client';
import type { Schemas } from '@/shared/api/types';

/** ITN-18: the budget of a public itinerary in another currency, read in the browser. */
export function fetchPublicBudget(
  itineraryId: string,
  currency: string,
): Promise<Schemas['BudgetSummaryDto']> {
  return unwrap(
    api.GET('/api/itineraries/public/{id}/budget-summary', {
      params: { path: { id: itineraryId }, query: { currency } },
    }),
  );
}
