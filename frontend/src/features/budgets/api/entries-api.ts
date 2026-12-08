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
  );
}

/** ITN-14: changes the category, amount, currency or note of an entry. */
export function updateEntry(
  id: string,
  body: UpdateEntryBody,
): Promise<BudgetEntry> {
  return unwrap(
    api.PATCH('/api/budgets/{id}', { params: { path: { id } }, body }),
  );
}

/** ITN-14: removes an entry. */
export async function deleteEntry(id: string): Promise<void> {
  await unwrap(api.DELETE('/api/budgets/{id}', { params: { path: { id } } }));
}
