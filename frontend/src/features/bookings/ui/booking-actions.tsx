import type { ReactNode } from 'react';
import { canCancelFlight, canCancelHotel } from '../model/cancellation';
import type { FlightBookingDetails, HotelBookingDetails } from '../model/types';
import { CancelBooking } from './cancel-booking';

/**
 * Controls under a flight booking (FLT-26). A server component: it decides from the booking and the
 * current time which client controls to render; null when there is nothing to do.
 */
export function FlightBookingActions({
  booking,
}: {
  booking: FlightBookingDetails;
}): ReactNode {
  if (!canCancelFlight(booking, new Date())) return null;
  return (
    <div className="flex flex-wrap gap-3">
      <CancelBooking kind="flights" id={booking.id} />
    </div>
  );
}

/** Controls under a hotel reservation (HTL-21). */
export function HotelBookingActions({
  booking,
}: {
  booking: HotelBookingDetails;
}): ReactNode {
  if (!canCancelHotel(booking, new Date())) return null;
  return (
    <div className="flex flex-wrap gap-3">
      <CancelBooking kind="hotels" id={booking.id} />
    </div>
  );
}
