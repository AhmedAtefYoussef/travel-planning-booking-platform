/** Display helpers for one row of the admin bookings list. Pure. */
import { formatCalendarDate, formatInZone } from '@/shared/lib/format';
import type { AdminBooking } from './types';

/** Hotels show their local check-in/out days; flights show first departure and last arrival in UTC. */
export function bookingTravelDates(booking: AdminBooking): string {
  if (booking.checkIn && booking.checkOut)
    return `${formatCalendarDate(booking.checkIn)} – ${formatCalendarDate(booking.checkOut)}`;
  return `${formatInZone(booking.startsAt, 'UTC')} – ${formatInZone(booking.endsAt, 'UTC')}`;
}

/** The day a booking was made, in UTC. */
export function bookingCreatedDate(booking: AdminBooking): string {
  return formatCalendarDate(booking.createdAt.slice(0, 10));
}
