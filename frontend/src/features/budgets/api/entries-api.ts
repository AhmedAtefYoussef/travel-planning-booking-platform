import { refreshPublicItinerary } from '@/features/itineraries';
import { api, unwrap } from '@/shared/api/client';
import type {
  BudgetEntry,
  CreateEntryBody,
  UpdateEntryBody,
} from '../model/entries';

/** ITN-14: adds a budget entry to one day of the user's itinerary. */
export function createEntry(
  itineraryId: string,
  dayId: string,
  body: CreateEntryBody,
): Promise<BudgetEntry> {
  return unwrap(
    api.POST('/api/itineraries/{id}/days/{dayId}/budgets', {
      params: { path: { id: itineraryId, dayId } },
      body,
    }),
  ).then(refreshed);
}

/** ITN-14: changes the category, amount, currency or note of an entry. */
export function updateEntry(
  id: string,
  body: UpdateEntryBody,
): Promise<BudgetEntry> {
  return unwrap(
    api.PATCH('/api/budgets/{id}', { params: { path: { id } }, body }),
  ).then(refreshed);
}

/** ITN-14: removes an entry of the given itinerary. */
export async function deleteEntry(
  id: string,
  itineraryId: string,
): Promise<void> {
  await unwrap(api.DELETE('/api/budgets/{id}', { params: { path: { id } } }));
  await refreshPublicItinerary(itineraryId).catch(() => undefined);
}

/**
 * The public page of the itinerary shows its converted budget (ITN-18, ITN-21), so a change here
 * expires that cached page at once (the same as the day planner does for activities).
 */
async function refreshed(entry: BudgetEntry): Promise<BudgetEntry> {
  await refreshPublicItinerary(entry.itineraryId).catch(() => undefined);
  return entry;
}
