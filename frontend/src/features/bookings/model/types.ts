import type { Schemas } from '@/shared/api/types';

/** Row of GET /api/flight-bookings (FLT-25). */
export type FlightBookingRow = Schemas['MyFlightBookingDto'];
/** Row of GET /api/hotel-bookings (HTL-20). */
export type HotelBookingRow = Schemas['MyHotelReservationDto'];
/** GET /api/flight-bookings/{id}. */
export type FlightBookingDetails = Schemas['FlightBookingDto'];
/** GET /api/hotel-bookings/{id}. */
export type HotelBookingDetails = Schemas['HotelReservationDto'];
/** GET /api/flight-bookings/{id}/seats and the PATCH answer (FLT-28). */
export type SeatMap = Schemas['SeatMapDto'];

/** GET /api/refunds/{id} (PAY-03). */
export type RefundDetails = Schemas['RefundDto'];

/** GET /api/{flight,hotel}-bookings/{id}/refund-quote (FLT-26, HTL-21). */
export type RefundQuote = Schemas['RefundQuoteDto'];
/** GET /api/hotel-bookings/{id}/review (HTL-23). */
export type HotelReview = Schemas['ReviewDto'];

/** The page fields the lists use from the shared paging envelope (GEN-05). */
export interface BookingPage<T> {
  items: T[];
  page: number;
  total: number;
  totalPages: number;
}
