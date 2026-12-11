import { api, unwrap } from '@/shared/api/client';
import { downloadFile } from '@/shared/api/download';
import { isApiError } from '@/shared/api/errors';
import type { CreateReviewBody, UpdateReviewBody } from '../model/review';
import type {
  FlightBookingDetails,
  HotelBookingDetails,
  HotelReview,
  RefundQuote,
} from '../model/types';

/** FLT-26: what cancelling this flight booking would refund now (409 when it cannot be cancelled). */
export function getFlightRefundQuote(id: string): Promise<RefundQuote> {
  return unwrap(
    api.GET('/api/flight-bookings/{id}/refund-quote', {
      params: { path: { id } },
    }),
  );
}

/** HTL-21: what cancelling this hotel reservation would refund now. */
export function getHotelRefundQuote(id: string): Promise<RefundQuote> {
  return unwrap(
    api.GET('/api/hotel-bookings/{id}/refund-quote', {
      params: { path: { id } },
    }),
  );
}

/** FLT-26: cancels a confirmed flight booking; `refund` is null when 0% applies. */
export function cancelFlightBooking(id: string): Promise<FlightBookingDetails> {
  return unwrap(
    api.POST('/api/flight-bookings/{id}/cancel', { params: { path: { id } } }),
  );
}

/** HTL-21: cancels a confirmed hotel reservation. */
export function cancelHotelBooking(id: string): Promise<HotelBookingDetails> {
  return unwrap(
    api.POST('/api/hotel-bookings/{id}/cancel', { params: { path: { id } } }),
  );
}

/** HTL-23: the caller's review of this reservation, or null when there is none yet (404). */
export async function getHotelReview(id: string): Promise<HotelReview | null> {
  try {
    return await unwrap(
      api.GET('/api/hotel-bookings/{id}/review', { params: { path: { id } } }),
    );
  } catch (e) {
    if (isApiError(e) && e.status === 404) return null;
    throw e;
  }
}

export function createHotelReview(
  id: string,
  body: CreateReviewBody,
): Promise<HotelReview> {
  return unwrap(
    api.POST('/api/hotel-bookings/{id}/review', {
      params: { path: { id } },
      body,
    }),
  );
}

export function updateReview(
  id: string,
  body: UpdateReviewBody,
): Promise<HotelReview> {
  return unwrap(
    api.PATCH('/api/reviews/{id}', { params: { path: { id } }, body }),
  );
}

export async function deleteReview(id: string): Promise<void> {
  await unwrap(api.DELETE('/api/reviews/{id}', { params: { path: { id } } }));
}

/** FLT-23: downloads the e-ticket PDF through the API client, so an expired session is refreshed first. */
export function downloadETicket(bookingId: string): Promise<void> {
  return downloadFile(
    api.GET('/api/flight-bookings/{id}/e-ticket', {
      params: { path: { id: bookingId } },
      parseAs: 'blob',
    }),
    'e-ticket.pdf',
  );
}
