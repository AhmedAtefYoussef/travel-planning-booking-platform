import { api, unwrap } from '@/shared/api/client';
import type { Schemas } from '@/shared/api/types';

/**
 * ITN-18: the itinerary's budget in the user's preferred currency (ACC-09). The city-group subtotals
 * on the itinerary page come from it, so every amount is shown in one currency. It fails with a
 * 503 when no exchange rate was ever cached; callers then keep the per-currency amounts.
 */
export function getBudgetSummary(
  itineraryId: string,
): Promise<Schemas['BudgetSummaryDto']> {
  return unwrap(
    api.GET('/api/itineraries/{id}/budget-summary', {
      params: { path: { id: itineraryId } },
    }),
  );
}
