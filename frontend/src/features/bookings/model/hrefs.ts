/** Link builders for "My bookings"; dynamic paths are built here like checkout's `payPath`. */
import { payPath } from '@/features/checkout';
import { ROUTES } from '@/shared/config/routes';
import type { BookingStatus } from '@/shared/ui/status-badge';
import type { BookingGroup, BookingKind, ListParams } from './params';

/** `/bookings?kind=&group=&page=`; page 1 is left out. */
export function bookingsHref(params: ListParams): string {
  const query = new URLSearchParams({
    kind: params.kind,
    group: params.group,
  });
  if (params.page > 1) query.set('page', String(params.page));
  return `${ROUTES.bookings}?${query}`;
}

/** Tabs keep the other filter and always return to page 1. */
export function kindTabHref(current: ListParams, kind: BookingKind): string {
  return bookingsHref({ kind, group: current.group, page: 1 });
}

export function groupTabHref(current: ListParams, group: BookingGroup): string {
  return bookingsHref({ kind: current.kind, group, page: 1 });
}

/** Pagination keeps kind and group. */
export function pageHref(current: ListParams, page: number): string {
  return bookingsHref({ ...current, page });
}

export function flightBookingPath(id: string): string {
  return `${ROUTES.bookingFlights}/${encodeURIComponent(id)}`;
}

export function hotelBookingPath(id: string): string {
  return `${ROUTES.bookingHotels}/${encodeURIComponent(id)}`;
}

/** Same-origin URL of the flight e-ticket PDF (FLT-23); the browser sends the session cookie. */
export function eTicketUrl(bookingId: string): string {
  return `/api/flight-bookings/${encodeURIComponent(bookingId)}/e-ticket`;
}

/** An unpaid hold resumes at checkout; every other booking opens its detail page. */
export function rowHref(
  kind: BookingKind,
  booking: { id: string; status: BookingStatus },
): string {
  if (booking.status === 'PENDING_PAYMENT') {
    return payPath(kind === 'flights' ? 'flight' : 'hotel', booking.id);
  }
  return kind === 'flights'
    ? flightBookingPath(booking.id)
    : hotelBookingPath(booking.id);
}

/** Only paid, still-valid flight bookings have an e-ticket (FLT-23). */
export function canDownloadETicket(status: BookingStatus): boolean {
  return status === 'CONFIRMED' || status === 'COMPLETED';
}
