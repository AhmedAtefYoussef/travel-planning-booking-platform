/** Display helpers for one row of the admin bookings list. Pure. */
import { formatCalendarDate, formatInZone } from '@/shared/lib/format';
import type { AdminBooking } from './types';

/**
 * Hotels show their local check-in/out days; flights show first departure and last arrival in the
 * local time of their airports (GEN-06), falling back to UTC for an end whose zone the API did not send.
 */
export function bookingTravelDates(booking: AdminBooking): string {
  if (booking.checkIn && booking.checkOut)
    return `${formatCalendarDate(booking.checkIn)} – ${formatCalendarDate(booking.checkOut)}`;
  const start = formatInZone(
    booking.startsAt,
    booking.startsAtTimeZone ?? 'UTC',
  );
  const end = formatInZone(booking.endsAt, booking.endsAtTimeZone ?? 'UTC');
  return `${start} – ${end}`;
}

/** The day a booking was made, in UTC. */
export function bookingCreatedDate(booking: AdminBooking): string {
  return formatCalendarDate(booking.createdAt.slice(0, 10));
}
