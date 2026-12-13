import type { ReactNode } from 'react';
import { canCancelFlight, canCancelHotel } from '../model/cancellation';
import { canReviewStay } from '../model/review';
import type { FlightBookingDetails, HotelBookingDetails } from '../model/types';
import { CancelBooking } from './cancel-booking';
import { HotelReview } from './hotel-review';
import { SeatPicker } from './seat-picker';

/**
 * Controls under a flight booking (FLT-26). A server component: it decides from the booking and the
 * current time which client controls to render; null when there is nothing to do.
 */
export function FlightBookingActions({
  booking,
}: {
  booking: FlightBookingDetails;
}): ReactNode {
  const cancel = canCancelFlight(booking, new Date());
  // Seats can be chosen while the hold is open or the booking is confirmed and not yet departed (FLT-28).
  const seats = cancel || booking.status === 'PENDING_PAYMENT';
  if (!cancel && !seats) return null;
  return (
    <div className="flex flex-col gap-6">
      {seats ? <SeatPicker booking={booking} /> : null}
      {cancel ? (
        <div className="flex flex-wrap gap-3">
          <CancelBooking kind="flights" id={booking.id} />
        </div>
      ) : null}
    </div>
  );
}

/** Controls under a hotel reservation: cancel (HTL-21) and the stay review (HTL-23). */
export function HotelBookingActions({
  booking,
}: {
  booking: HotelBookingDetails;
}): ReactNode {
  const now = new Date();
  const cancel = canCancelHotel(booking, now);
  const review = canReviewStay(booking, now);
  if (!cancel && !review) return null;
  return (
    <div className="flex flex-col gap-6">
      {cancel ? (
        <div className="flex flex-wrap gap-3">
          <CancelBooking kind="hotels" id={booking.id} />
        </div>
      ) : null}
      {review ? <HotelReview reservationId={booking.id} /> : null}
    </div>
  );
}
