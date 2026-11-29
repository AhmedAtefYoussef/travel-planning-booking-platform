import { api, unwrap } from '@/shared/api/client';
import type {
  FlightBookingDetails,
  HotelBookingDetails,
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
