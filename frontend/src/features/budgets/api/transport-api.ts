import { refreshPublicItinerary } from '@/features/itineraries';
import { api, unwrap } from '@/shared/api/client';
import type {
  CreateTransportBody,
  TransportCost,
  UpdateTransportBody,
} from '../model/transport';

/** ITN-16: adds an intercity transport cost to the user's itinerary. */
export function createTransport(
  itineraryId: string,
  body: CreateTransportBody,
): Promise<TransportCost> {
  return unwrap(
    api.POST('/api/itineraries/{id}/transport-costs', {
      params: { path: { id: itineraryId } },
      body,
    }),
  ).then(refreshed);
}

/** ITN-16: changes any of a transport cost's fields, its day included. */
export function updateTransport(
  id: string,
  body: UpdateTransportBody,
): Promise<TransportCost> {
  return unwrap(
    api.PATCH('/api/transport-costs/{id}', { params: { path: { id } }, body }),
  ).then(refreshed);
}

/** ITN-16: removes a transport cost of the given itinerary. */
export async function deleteTransport(
  id: string,
  itineraryId: string,
): Promise<void> {
  await unwrap(
    api.DELETE('/api/transport-costs/{id}', { params: { path: { id } } }),
  );
  await refreshPublicItinerary(itineraryId).catch(() => undefined);
}

/** Expires the cached public page of the itinerary, which shows its converted budget (ITN-18). */
async function refreshed(cost: TransportCost): Promise<TransportCost> {
  await refreshPublicItinerary(cost.itineraryId).catch(() => undefined);
  return cost;
}
