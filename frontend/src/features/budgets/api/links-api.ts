import { refreshPublicItinerary } from '@/features/itineraries';
import { api, unwrap } from '@/shared/api/client';
import type { LinkBookingBody, LinkedBooking } from '../model/links';

/**
 * ITN-27: links one of the traveller's confirmed bookings to a day of their itinerary. The API adds
 * it to the budget as a FLIGHT transport cost or an ACCOMMODATION entry with the booking's amount.
 */
export async function linkBooking(
  itineraryId: string,
  body: LinkBookingBody,
): Promise<LinkedBooking> {
  const linked = await unwrap(
    api.POST('/api/itineraries/{id}/bookings', {
      params: { path: { id: itineraryId } },
      body,
    }),
  );
  // The public page shows the converted budget too (ITN-18, ITN-21).
  await refreshPublicItinerary(itineraryId).catch(() => undefined);
  return linked;
}
