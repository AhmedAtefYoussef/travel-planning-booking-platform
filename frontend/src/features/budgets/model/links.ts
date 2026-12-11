import type { Schemas } from '@/shared/api/types';
import { formatCalendarDate, formatMoney } from '@/shared/lib/format';

export type LinkBookingBody = Schemas['LinkBookingDto'];
export type LinkedBooking = Schemas['LinkedBookingDto'];
export type LinkedBookingType = LinkBookingBody['type'];

type FlightRow = Schemas['MyFlightBookingDto'];
type HotelRow = Schemas['MyHotelReservationDto'];

/** One of the traveller's bookings that can be linked to an itinerary day (ITN-27). */
export interface LinkableBooking {
  type: LinkedBookingType;
  id: string;
  /** What the picker shows, e.g. "Flight FLT-ABC123 · CAI → CDG · EGP 12,500.00". */
  label: string;
}

/** Only these can be linked; the API refuses the rest with 409 BOOKING_NOT_CONFIRMED. */
const LINKABLE_STATUSES: readonly string[] = ['CONFIRMED', 'COMPLETED'];

export function isLinkableStatus(status: string): boolean {
  return LINKABLE_STATUSES.includes(status);
}

/** The outbound leg's airports: the route the linked transport cost gets. */
export function flightLabel(row: FlightRow): string {
  const outbound = row.segments[0];
  const route = outbound ? `${outbound.from} → ${outbound.to}` : 'Flight';
  const ref = row.reference ? ` ${row.reference}` : '';
  return `Flight${ref} · ${route} · ${formatMoney(row.totalMinor, row.currency)}`;
}

export function hotelLabel(row: HotelRow): string {
  const nights = `${row.nights} night${row.nights === 1 ? '' : 's'}`;
  return `${row.hotelName} · ${formatCalendarDate(row.checkIn)}, ${nights} · ${formatMoney(row.totalMinor, row.currency)}`;
}

/**
 * The picker's options from the traveller's flight and hotel lists: Confirmed or Completed only,
 * each once (the upcoming and past lists can both hold a trip that ends today).
 */
export function linkableBookings(
  flights: readonly FlightRow[],
  hotels: readonly HotelRow[],
): LinkableBooking[] {
  const seen = new Set<string>();
  const out: LinkableBooking[] = [];
  for (const row of flights) {
    if (!isLinkableStatus(row.status) || seen.has(row.id)) continue;
    seen.add(row.id);
    out.push({ type: 'FLIGHT', id: row.id, label: flightLabel(row) });
  }
  for (const row of hotels) {
    if (!isLinkableStatus(row.status) || seen.has(row.id)) continue;
    seen.add(row.id);
    out.push({ type: 'HOTEL', id: row.id, label: hotelLabel(row) });
  }
  return out;
}

/** The picker's value carries the type, since a flight and a hotel id are looked up apart. */
export function bookingOptionValue(booking: {
  type: LinkedBookingType;
  id: string;
}): string {
  return `${booking.type}:${booking.id}`;
}

export function parseBookingOption(
  value: string,
): { type: LinkedBookingType; bookingId: string } | null {
  const [type, bookingId] = value.split(':');
  if ((type !== 'FLIGHT' && type !== 'HOTEL') || !bookingId) return null;
  return { type, bookingId };
}
