/**
 * Pure business rules of a flight booking's life after the hold: who may see it, when it may be
 * cancelled, why a confirmation is refused, which accepted airline terms apply, and how a ticket needs
 * them. No I/O.
 *
 * Requirements: ACC-11 (404 for other people's bookings), FLT-22 / GEN-11 (hold expiry and the status
 * machine), FLT-23 (e-ticket only when confirmed), FLT-26 (cancellation), PAY-02 (accepted policy snapshot).
 */
import { HttpStatus } from '@nestjs/common';
import {
  BookingStatus,
  type AirlinePolicySnapshot,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { FlightBooking } from './schemas/flight-booking.schema';

/** ACC-11: the one 404 for an unknown id and for someone else's booking, so existence never leaks. */
export function notFound(): AppException {
  return new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    'Booking not found',
  );
}

/**
 * FLT-26, GEN-11: only a CONFIRMED booking can be cancelled (409 BOOKING_NOT_CONFIRMED), and a user
 * only before the outbound departure (409 CANCELLATION_WINDOW_CLOSED at or after it).
 */
export function assertCancellable(
  b: Pick<FlightBooking, 'status' | 'startsAt'>,
  now: Date,
  beforeDeparture: boolean,
): void {
  if (b.status !== BookingStatus.Confirmed) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.BOOKING_NOT_CONFIRMED,
      `This booking is ${b.status}; only a confirmed booking can be cancelled`,
    );
  }
  if (beforeDeparture && b.startsAt.getTime() <= now.getTime()) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.CANCELLATION_WINDOW_CLOSED,
      'The flight has already departed, so this booking can no longer be cancelled',
    );
  }
}

/** FLT-23: an e-ticket exists only for a CONFIRMED or COMPLETED booking that has its reference. */
export function assertTicketed(
  b: Pick<FlightBooking, 'status' | 'reference'>,
): asserts b is Pick<FlightBooking, 'status'> & { reference: string } {
  const ticketed =
    b.status === BookingStatus.Confirmed ||
    b.status === BookingStatus.Completed;
  if (!ticketed || !b.reference) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.BOOKING_NOT_CONFIRMED,
      `This booking is ${b.status}; an e-ticket exists only once it is confirmed`,
    );
  }
}

/**
 * PAY-02: the airline terms accepted for the segment at `index`, matched by flight number (the snapshot
 * lists one entry per segment, in order; the lookup survives a reordered list). Undefined when absent.
 */
export function acceptedTermsFor(
  accepted: readonly AirlinePolicySnapshot[],
  segment: { flightNumber: string },
  index: number,
): AirlinePolicySnapshot | undefined {
  return accepted[index]?.flightNumber === segment.flightNumber
    ? accepted[index]
    : accepted.find((a) => a.flightNumber === segment.flightNumber);
}

/**
 * FLT-26: the accepted terms of the OUTBOUND flight, which decide the refund tier for the whole booking
 * (FLT-12 a). A Confirmed booking always has a snapshot (payment is blocked until acceptance), so a
 * missing one is a defect (500), never a silent 0% refund.
 */
export function outboundTerms(
  booking: Pick<FlightBooking, 'segments' | 'policySnapshot'> & {
    _id: { toHexString(): string };
  },
): AirlinePolicySnapshot {
  const outbound = booking.segments[0];
  const accepted = booking.policySnapshot?.airlines;
  const id = booking._id.toHexString();
  if (!accepted) {
    throw new Error(
      `Confirmed flight booking ${id} has no accepted policy snapshot (PAY-02)`,
    );
  }
  const terms = acceptedTermsFor(accepted, outbound, 0);
  if (!terms) {
    throw new Error(
      `Flight booking ${id}: the accepted policy snapshot has no terms for outbound flight ${outbound.flightNumber}`,
    );
  }
  return terms;
}

/**
 * Why a booking could not be confirmed (it was not moved): HOLD_EXPIRED when the 10 minutes ran out
 * (FLT-22), otherwise INVALID_STATE_TRANSITION (GEN-11).
 */
export function confirmRefusal(
  current: Pick<FlightBooking, 'status' | 'holdExpiresAt'>,
  paidAt: Date,
): AppException {
  const holdOver =
    current.status === BookingStatus.Expired ||
    (current.status === BookingStatus.PendingPayment &&
      current.holdExpiresAt <= paidAt);
  return new AppException(
    HttpStatus.CONFLICT,
    holdOver ? ErrorCode.HOLD_EXPIRED : ErrorCode.INVALID_STATE_TRANSITION,
    holdOver
      ? 'The 10-minute hold on this booking has expired'
      : `This booking is ${current.status} and cannot be confirmed`,
  );
}
