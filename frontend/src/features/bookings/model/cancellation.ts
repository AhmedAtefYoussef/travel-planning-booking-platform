import { formatMoney } from '@/shared/lib/format';
import type { BookingKind } from './params';
import type {
  FlightBookingDetails,
  HotelBookingDetails,
  RefundQuote,
} from './types';

/** The calendar day (`YYYY-MM-DD`) of an instant in an IANA zone; UTC when the zone is unknown. */
export function todayInZone(now: Date, timeZone: string): string {
  const parts = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  try {
    return parts(timeZone);
  } catch {
    return parts('UTC');
  }
}

/**
 * Whether to offer "Cancel booking" for a flight (FLT-26): confirmed and the first departure still
 * ahead. Only a hint to hide a useless button: the API stays the authority and answers 409.
 */
export function canCancelFlight(
  booking: Pick<FlightBookingDetails, 'status' | 'segments'>,
  now: Date,
): boolean {
  if (booking.status !== 'CONFIRMED') return false;
  const departures = booking.segments.map((s) => Date.parse(s.departureUtc));
  if (departures.length === 0) return false;
  return Math.min(...departures) > now.getTime();
}

/**
 * Whether to offer "Cancel booking" for a hotel stay (HTL-21): confirmed and strictly before the
 * check-in day in the hotel's zone. The API treats the start of that local day as the check-in instant
 * (startsAt) and refuses once it has passed, so the button must vanish at midnight of the check-in day,
 * not at its end. Still only a hint: the API stays the authority and answers 409.
 */
export function canCancelHotel(
  booking: Pick<HotelBookingDetails, 'status' | 'checkIn' | 'timeZone'>,
  now: Date,
): boolean {
  if (booking.status !== 'CONFIRMED') return false;
  // YYYY-MM-DD strings compare in calendar order.
  return todayInZone(now, booking.timeZone) < booking.checkIn;
}

function moment(kind: BookingKind): string {
  return kind === 'flights' ? 'departure' : 'check-in';
}

export interface QuoteText {
  /** What the user gets back, in one sentence. */
  headline: string;
  /** The cancellation tier that produced the percent. */
  tier: string;
  /** What happens after confirming. */
  next: string;
  /** False when the quote is 0 and no refund is created. */
  hasRefund: boolean;
}

/** The words for a refund quote (FLT-26, HTL-21, PAY-03). Pure, so it is unit tested. */
export function describeQuote(
  quote: RefundQuote,
  kind: BookingKind,
  locale = 'en',
): QuoteText {
  const hasRefund = quote.amountMinor > 0;
  const headline = hasRefund
    ? `You will get ${formatMoney(quote.amountMinor, quote.currency, locale)} back (${quote.refundPercent}% of what you paid).`
    : 'No refund applies to this cancellation (0%).';
  const tier = quote.tierApplied
    ? `Tier applied: ${quote.tierApplied.daysBefore} or more days before ${moment(kind)}: ${quote.tierApplied.refundPercent}%.`
    : `Tier applied: none. Your ${moment(kind)} is closer than the earliest refund tier.`;
  const next = hasRefund
    ? 'The booking is cancelled right away and cannot be restored. The refund is sent to your original payment method; follow its status on this page.'
    : 'The booking is cancelled right away and cannot be restored. Nothing is returned to your payment method.';
  return { headline, tier, next, hasRefund };
}

/** Toast text after a successful cancellation; `refund` is null when 0% applied. */
export function cancelSuccessMessage(
  refund: { amountMinor: number; currency: string } | null | undefined,
  locale = 'en',
): string {
  return refund
    ? `Booking cancelled. A refund of ${formatMoney(refund.amountMinor, refund.currency, locale)} is on its way.`
    : 'Booking cancelled. No refund applies.';
}

/** Dialog text for a failed quote or cancellation, chosen by status and error code, never by message. */
export function cancelErrorMessage(status: number, code?: string): string {
  if (code === 'BOOKING_NOT_CONFIRMED') {
    return 'Only confirmed bookings can be cancelled. This booking is not confirmed, so it cannot be cancelled.';
  }
  if (code === 'CANCELLATION_WINDOW_CLOSED') {
    return 'The cancellation window has closed: the trip has already started, so this booking can no longer be cancelled.';
  }
  if (code === 'CONFLICT' || status === 409) {
    return 'This booking changed while you were looking at it, so it cannot be cancelled now. Reload the page and check its status.';
  }
  if (code === 'NOT_FOUND' || status === 404) {
    return 'We could not find this booking.';
  }
  if (status === 0) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (status === 429 || code === 'TOO_MANY_REQUESTS') {
    return 'Too many requests. Wait a moment and try again.';
  }
  if (status >= 500) {
    return 'Our servers had a problem. Please try again shortly.';
  }
  return 'We could not cancel this booking. Please try again.';
}

/** A 409 (or 404) on the quote means the booking cannot be cancelled: confirming must stay disabled. */
export function isBlockedStatus(status: number): boolean {
  return status === 409 || status === 404;
}
