/**
 * Pure rules of a flight change (FLT-27 bonus): what may be changed, to what, and what the swap and its
 * notice look like. No I/O; FlightChangesService loads the data and applies the results.
 *
 * Requirements: FLT-27 (change flight), GEN-11 (only a CONFIRMED booking changes), PAY-02 (accepted
 * terms follow the flight number).
 */
import { HttpStatus } from '@nestjs/common';
import { BookingStatus, type BookableCabin } from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { ChangeFlightDto } from './dto/flight-change.dto';
import type {
  FlightBooking,
  FlightSegment,
} from './schemas/flight-booking.schema';
import type { FlightChange } from './schemas/flight-change.schema';

/** CHANGE_NOT_ALLOWED (409): the requested change breaks a rule of FLT-27. */
export function changeNotAllowed(message: string): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CHANGE_NOT_ALLOWED,
    message,
  );
}

/** CHANGE_ALREADY_USED (409): a booking can be changed one time. */
export function changeAlreadyUsed(): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CHANGE_ALREADY_USED,
    'This booking has already been changed once; a booking can be changed one time',
  );
}

/**
 * FLT-27: the segment to change must exist and not have departed, and the booking must be CONFIRMED.
 * Returns that segment and its index (default 0, the outbound flight).
 */
export function changeableSegment(
  booking: Pick<FlightBooking, 'status' | 'segments'>,
  dto: Pick<ChangeFlightDto, 'segmentIndex'>,
  now: Date,
): { index: number; old: FlightSegment } {
  if (booking.status !== BookingStatus.Confirmed) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.BOOKING_NOT_CONFIRMED,
      `This booking is ${booking.status}; only a confirmed booking can be changed`,
    );
  }
  const index = dto.segmentIndex ?? 0;
  const old = booking.segments[index];
  if (!old) {
    throw changeNotAllowed(
      `This booking has no segment ${index} (a one-way booking has only segment 0)`,
    );
  }
  if (old.departureUtc.getTime() <= now.getTime()) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.CANCELLATION_WINDOW_CLOSED,
      'That flight has already departed, so it can no longer be changed',
    );
  }
  return { index, old };
}

/** FLT-27: a change keeps the route, the cabin class and the airline that were booked. */
export function assertSameRoute(
  target: Pick<BookableCabin, 'from' | 'to' | 'cabinClass' | 'airlineId'>,
  old: FlightSegment,
): void {
  if (
    target.from !== old.from ||
    target.to !== old.to ||
    target.cabinClass !== old.cabinClass ||
    target.airlineId !== old.airlineId.toHexString()
  ) {
    throw changeNotAllowed(
      `A change keeps the route (${old.from} -> ${old.to}), the cabin (${old.cabinClass}) and the airline you booked`,
    );
  }
}

/**
 * Can the swap still be applied? The booking must still be CONFIRMED on the flight the change was made
 * from, and that flight must not have departed.
 */
export function canSwap(
  booking: Pick<FlightBooking, 'status' | 'segments'> | null,
  change: Pick<FlightChange, 'segmentIndex' | 'oldFlightId'>,
  now: Date,
): boolean {
  const old = booking?.segments[change.segmentIndex];
  return (
    !!booking &&
    booking.status === BookingStatus.Confirmed &&
    !!old &&
    old.flightId.equals(change.oldFlightId) &&
    old.departureUtc.getTime() > now.getTime()
  );
}

/**
 * The booking fields the swap writes: only the changed leg is replaced (a round trip keeps its other
 * leg), the total follows, and the accepted terms (PAY-02) follow the flight number (same airline, so
 * the same tiers). `startsAt`/`endsAt` span the new first and last segments.
 */
export function swapUpdate(
  booking: Pick<FlightBooking, 'segments' | 'policySnapshot'>,
  change: Pick<
    FlightChange,
    'segmentIndex' | 'newSegment' | 'oldFlightNumber' | 'newTotalMinor'
  >,
): Record<string, unknown> {
  const segments = booking.segments.map((s, i) =>
    i === change.segmentIndex ? change.newSegment : s,
  );
  const airlines = booking.policySnapshot?.airlines?.map((a) =>
    a.flightNumber === change.oldFlightNumber
      ? { ...a, flightNumber: change.newSegment.flightNumber }
      : a,
  );
  const set: Record<string, unknown> = {
    segments,
    totalMinor: change.newTotalMinor,
    startsAt: segments[0].departureUtc,
    endsAt: segments[segments.length - 1].arrivalUtc,
  };
  if (airlines) set['policySnapshot.airlines'] = airlines;
  return set;
}

/** The in-app notice text for a completed change, by what happened to the fare difference. */
export function changedNoticeBody(
  change: Pick<FlightChange, 'differenceMinor' | 'newSegment'>,
): string {
  const flies = `Your booking now flies on ${change.newSegment.flightNumber}.`;
  if (change.differenceMinor > 0)
    return `${flies} The fare difference was paid.`;
  if (change.differenceMinor < 0) {
    return `${flies} The fare difference is being refunded.`;
  }
  return `${flies.slice(0, -1)} at the same fare.`;
}

/** A webhook replay: this change was already confirmed by this very payment (a no-op, PAY-01). */
export function isConfirmedBy(
  change: Pick<FlightChange, 'status' | 'paymentId'>,
  paymentId: string,
): boolean {
  return (
    change.status === BookingStatus.Confirmed &&
    change.paymentId?.toHexString() === paymentId
  );
}

/** HOLD_EXPIRED unless the change is still PENDING_PAYMENT and its 10 minutes outlast `paidAt` (FLT-22). */
export function assertHoldAlive(
  change: Pick<FlightChange, 'status' | 'holdExpiresAt'>,
  paidAt: Date,
): void {
  if (
    change.status !== BookingStatus.PendingPayment ||
    change.holdExpiresAt <= paidAt
  ) {
    throw new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.HOLD_EXPIRED,
      'The 10-minute hold on this flight change has expired',
    );
  }
}
