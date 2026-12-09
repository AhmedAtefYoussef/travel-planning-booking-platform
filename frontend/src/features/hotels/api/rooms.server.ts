import 'server-only';
import { connection } from 'next/server';
import { toApiError } from '@/shared/api/errors';
import { serverApi } from '@/shared/api/server';
import type { Page, Schemas } from '@/shared/api/types';
import type { Stay, StayErrorsWithGuests } from '../model/selection';

export type FreeRoom = Schemas['HotelRoomSummaryDto'];

export type FreeRoomsOutcome =
  | { ok: true; page: Page<FreeRoom> }
  /** The API refused the stay (e.g. a check-in already past at the hotel): shown in a FormAlert under the stay form. */
  | { ok: false; message: string; errors: StayErrorsWithGuests }
  /** Unknown or deactivated hotel (404, ACC-15). */
  | { ok: false; notFound: true };

/**
 * HTL-15 rooms free for every night of the stay, cheapest first, with each room's stay total,
 * 10 per page (GEN-05). Per request and uncached: rooms are booked and released all the time.
 * Network and server failures throw, so the route's error boundary offers a retry.
 */
export async function getFreeRooms(
  hotelId: string,
  stay: Stay,
  page: number,
): Promise<FreeRoomsOutcome> {
  await connection();
  const api = await serverApi();
  const { data, error, response } = await api
    .GET('/api/hotels/{id}/rooms/available', {
      params: {
        path: { id: hotelId },
        query: { checkIn: stay.checkIn, checkOut: stay.checkOut, page },
      },
    })
    .catch(() => {
      throw new Error('Could not load the free rooms. Please try again.');
    });
  if (data) return { ok: true, page: data as Page<FreeRoom> };
  if (response.status === 404) return { ok: false, notFound: true };
  if (response.status === 400) {
    const { message, fieldErrors } = toApiError(response, error);
    return {
      ok: false,
      message,
      errors: { checkIn: fieldErrors.checkIn, checkOut: fieldErrors.checkOut },
    };
  }
  throw new Error('Could not load the free rooms. Please try again.');
}
