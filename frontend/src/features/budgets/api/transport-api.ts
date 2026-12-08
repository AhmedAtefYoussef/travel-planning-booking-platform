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
  );
}

/** ITN-16: changes any of a transport cost's fields, its day included. */
export function updateTransport(
  id: string,
  body: UpdateTransportBody,
): Promise<TransportCost> {
  return unwrap(
    api.PATCH('/api/transport-costs/{id}', { params: { path: { id } }, body }),
  );
}

/** ITN-16: removes a transport cost. */
export async function deleteTransport(id: string): Promise<void> {
  await unwrap(
    api.DELETE('/api/transport-costs/{id}', { params: { path: { id } } }),
  );
}
