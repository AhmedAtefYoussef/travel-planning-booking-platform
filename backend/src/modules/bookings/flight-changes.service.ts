import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  Types,
  type ClientSession,
  type Connection,
  type Model,
} from 'mongoose';
import {
  BookingStatus,
  BookingType,
  FLIGHT_INVENTORY,
  HOLD_DURATION_MS,
  NOTIFICATIONS_SERVICE,
  NotificationType,
  REFUNDS_SERVICE,
  RefundReason,
  type FlightInventory,
  type NotificationsService,
  type PayableBooking,
  type PayableSnapshot,
  type RefundsService,
} from '../../common/contracts';
import { assertEmailVerified } from '../../common/auth/email-verified';
import { assertOwner } from '../../common/auth/access';
import type { AuthUser } from '../../common/auth/auth.types';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { runInTransaction } from '../../common/utils/transaction';
import { FlightBookingsService } from './flight-bookings.service';
import type { ChangeFlightDto, FlightChangeDto } from './dto/flight-change.dto';
import { EXPIRY_BATCH } from './hold-limit';
import { FlightBooking } from './schemas/flight-booking.schema';
import {
  FlightChange,
  type FlightChangeDocument,
} from './schemas/flight-change.schema';
import { SeatAssignment } from './schemas/seat-assignment.schema';

const DUPLICATE_KEY = 11000;

const notFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    'Flight booking not found',
  );

/**
 * FLT-27 (bonus): change a Confirmed flight booking's flight or date, same route, cabin and airline.
 *
 * The booking stays CONFIRMED on its old flight until the swap, so it is never half changed. The
 * difference is the new fare minus the old one, both at today's fares for the same passengers:
 *
 * - higher: the new seats are held for 10 minutes in a `flight_booking_changes` document that is paid like
 *   a booking (this class is the FLIGHT_CHANGE payable, PAY-01); the swap happens when Stripe's webhook
 *   confirms the payment, in the webhook's own transaction;
 * - lower or equal: the swap happens at once and the difference is refunded to the original payment
 *   through REFUNDS_SERVICE (PAY-03), in the change's own refund slot.
 *
 * One change per booking (unique index): every refund then maps to one slot and one PaymentIntent.
 */
@Injectable()
export class FlightChangesService implements PayableBooking {
  private readonly logger = new Logger(FlightChangesService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
    @InjectModel(FlightChange.name)
    private readonly changes: Model<FlightChange>,
    @InjectModel(SeatAssignment.name)
    private readonly seatAssignments: Model<SeatAssignment>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(FLIGHT_INVENTORY) private readonly inventory: FlightInventory,
    @Inject(REFUNDS_SERVICE) private readonly refunds: RefundsService,
    @Inject(NOTIFICATIONS_SERVICE)
    private readonly notifications: NotificationsService,
    private readonly flights: FlightBookingsService,
  ) {}

  /* ---------------------------------- PATCH change-flight ---------------------------------- */

  async change(
    user: AuthUser,
    bookingId: string,
    dto: ChangeFlightDto,
    now: Date = new Date(),
  ): Promise<FlightChangeDto> {
    assertEmailVerified(user);
    const booking = Types.ObjectId.isValid(bookingId)
      ? await this.bookings.findById(bookingId).lean().exec()
      : null;
    if (!booking) throw notFound();
    assertOwner(user, booking.userId, {
      notFound: true,
      notFoundMessage: notFound().message,
    });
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
      throw this.invalid(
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
    if (await this.changes.exists({ bookingId: booking._id, live: true })) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CHANGE_ALREADY_USED,
        'This booking has already been changed once; a booking can be changed one time',
      );
    }
    if (dto.flightId === old.flightId.toHexString()) {
      throw this.invalid('Choose a different flight to change to');
    }
    const target = await this.inventory.getBookableCabin(
      dto.flightId,
      dto.cabinId,
      now,
    );
    if (!target) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'The flight or cabin to change to was not found',
      );
    }
    if (
      target.from !== old.from ||
      target.to !== old.to ||
      target.cabinClass !== old.cabinClass ||
      target.airlineId !== old.airlineId.toHexString()
    ) {
      throw this.invalid(
        `A change keeps the route (${old.from} -> ${old.to}), the cabin (${old.cabinClass}) and the airline you booked`,
      );
    }

    // The same passengers on the old and on the new legs, at today's fares: the difference is the price.
    const legs = booking.segments.map((s) => ({
      flightId: s.flightId.toHexString(),
      cabinId: s.cabinId.toHexString(),
    }));
    const moved = legs.map((l, i) =>
      i === index ? { flightId: dto.flightId, cabinId: dto.cabinId } : l,
    );
    const [before, after] = await Promise.all([
      this.flights.priceTrip(booking.passengers, legs, now),
      this.flights.priceTrip(booking.passengers, moved, now),
    ]);
    const differenceMinor = after.quote.totalMinor - before.quote.totalMinor;
    const q = after.quote.segments[index];
    const newSegment = {
      flightId: new Types.ObjectId(q.flightId),
      cabinId: new Types.ObjectId(q.cabinId),
      cabinClass: q.cabinClass,
      airlineId: old.airlineId,
      flightNumber: q.flightNumber,
      from: q.from,
      to: q.to,
      departureUtc: q.departureUtc,
      arrivalUtc: q.arrivalUtc,
      seats: old.seats,
      fareMinor: q.fareMinor,
    };
    const instant = differenceMinor <= 0;

    const created = await runInTransaction(this.connection, async (session) => {
      const at = new Date(Math.max(now.getTime(), Date.now()));
      const ok = await this.inventory.reserveSeats(
        dto.flightId,
        dto.cabinId,
        old.seats,
        session,
      );
      if (!ok) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.INSUFFICIENT_INVENTORY,
          `Flight ${target.flightNumber} does not have ${old.seats} seat(s) left in that cabin`,
        );
      }
      let doc: FlightChangeDocument;
      try {
        [doc] = await this.changes.create(
          [
            {
              bookingId: booking._id,
              userId: booking.userId,
              segmentIndex: index,
              oldFlightId: old.flightId,
              oldCabinId: old.cabinId,
              oldFlightNumber: old.flightNumber,
              seats: old.seats,
              newSegment,
              differenceMinor,
              newTotalMinor: booking.totalMinor + differenceMinor,
              currency: booking.currency,
              status: BookingStatus.PendingPayment,
              holdExpiresAt: new Date(at.getTime() + HOLD_DURATION_MS),
            },
          ],
          { session },
        );
      } catch (e) {
        if ((e as { code?: number }).code === DUPLICATE_KEY) {
          throw new AppException(
            HttpStatus.CONFLICT,
            ErrorCode.CHANGE_ALREADY_USED,
            'This booking has already been changed once; a booking can be changed one time',
          );
        }
        throw e;
      }
      if (instant) {
        await this.confirmAndSwap(doc, at, session, null);
        if (differenceMinor < 0) {
          const refund = await this.refunds.refundFor(
            {
              bookingType: BookingType.FlightChange,
              bookingId: doc.id,
              parentBookingId: bookingId,
              userId: booking.userId.toHexString(),
              paymentId: booking.paymentId!.toHexString(),
              quote: {
                amountMinor: -differenceMinor,
                currency: booking.currency,
                refundPercent: 100,
                tierApplied: null,
                daysBefore: 0,
              },
              reason: RefundReason.FareDifference,
            },
            session,
          );
          if (refund) {
            doc.refundId = new Types.ObjectId(refund.refundId);
            await this.changes
              .updateOne(
                { _id: doc._id },
                { $set: { refundId: doc.refundId } },
                { session },
              )
              .exec();
          }
        }
      }
      return doc;
    });
    return this.toDto(
      (await this.changes.findById(created._id).lean().exec()) ?? created,
    );
  }

  /* ------------------------------ FLIGHT_CHANGE payable (PAY-01) ------------------------------ */

  async getPayable(changeId: string, userId: string): Promise<PayableSnapshot> {
    const change = Types.ObjectId.isValid(changeId)
      ? await this.changes.findById(changeId).lean().exec()
      : null;
    // Someone else's change is "not found", never "forbidden": no existence leak (ACC-11).
    if (!change || change.userId.toHexString() !== userId) throw notFound();
    const booking = await this.bookings
      .findById(change.bookingId)
      .lean()
      .exec();
    if (!booking) throw notFound();
    return {
      bookingType: BookingType.FlightChange,
      bookingId: changeId,
      userId,
      status: change.status,
      amountMinor: change.differenceMinor,
      currency: change.currency,
      holdExpiresAt: change.holdExpiresAt,
      // The terms the traveller accepted on the booking (PAY-02) carry over: same airline.
      policiesAcceptedAt: booking.policiesAcceptedAt ?? null,
      policiesVersion: booking.policySnapshot?.version ?? null,
      reference: booking.reference ?? null,
    };
  }

  /**
   * PENDING_PAYMENT -> CONFIRMED after Stripe confirmed the payment of the higher fare, and the swap, in
   * the caller's transaction. Idempotent for a replayed webhook. HOLD_EXPIRED when the 10 minutes were
   * over (or the change was released), INVALID_STATE_TRANSITION when the booking can no longer take the
   * swap: PAY-01 then refunds the payment in full.
   */
  async markConfirmed(
    changeId: string,
    input: { paymentId: string; paidAt?: Date },
    session?: ClientSession,
    now: Date = new Date(),
  ): Promise<void> {
    const paidAt = input.paidAt ?? now;
    const change = await this.changes
      .findById(changeId, null, { session })
      .exec();
    if (!change) throw notFound();
    if (
      change.status === BookingStatus.Confirmed &&
      change.paymentId?.toHexString() === input.paymentId
    ) {
      return; // replayed webhook
    }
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
    // The new flight must still be bookable (it may have been cancelled or its airline deactivated).
    const target = await this.inventory.getBookableCabin(
      change.newSegment.flightId.toHexString(),
      change.newSegment.cabinId.toHexString(),
      paidAt,
    );
    if (!target || target.unavailableReason) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        'The new flight can no longer be booked',
      );
    }
    await this.confirmAndSwap(change, now, session, input.paymentId);
  }

  markPaymentFailed(
    changeId: string,
    input: { paymentId: string; reason: string },
  ): Promise<void> {
    // Informational only: the change stays PENDING_PAYMENT so the user can retry until the hold ends.
    this.logger.log(
      `Payment ${input.paymentId} for flight change ${changeId} failed: ${input.reason}`,
    );
    return Promise.resolve();
  }

  /* ----------------------------------------- expiry ----------------------------------------- */

  /** Pending changes past their 10 minutes: EXPIRED, and the new seats go back. */
  async expireHolds(now: Date = new Date()): Promise<number> {
    const due = await this.changes
      .find(
        { status: BookingStatus.PendingPayment, holdExpiresAt: { $lte: now } },
        { _id: 1 },
      )
      .sort({ holdExpiresAt: 1 })
      .limit(EXPIRY_BATCH)
      .lean()
      .exec();
    let expired = 0;
    for (const { _id } of due) {
      try {
        const done = await runInTransaction(this.connection, (session) =>
          this.release(_id, session, { holdExpiresAt: { $lte: now } }),
        );
        if (done) expired += 1;
      } catch (e) {
        this.logger.error(
          `Expiring flight change ${_id.toHexString()} failed; it stays held until the next run`,
          e instanceof Error ? e.stack : String(e),
        );
      }
    }
    if (expired) this.logger.log(`Expired ${expired} flight change hold(s)`);
    return expired;
  }

  /* ---------------------------------------- internals ---------------------------------------- */

  private async release(
    id: Types.ObjectId,
    session: ClientSession,
    where: Record<string, unknown> = {},
  ): Promise<boolean> {
    const change = await this.changes
      .findOneAndUpdate(
        { ...where, _id: id, status: BookingStatus.PendingPayment },
        { $set: { status: BookingStatus.Expired, live: false } },
        { returnDocument: 'before', session },
      )
      .lean()
      .exec();
    if (!change) return false;
    const released = await this.inventory.releaseSeats(
      change.newSegment.flightId.toHexString(),
      change.newSegment.cabinId.toHexString(),
      change.seats,
      session,
    );
    if (!released) {
      this.logger.error(
        `Flight change ${id.toHexString()}: could not give ${change.seats} seat(s) back (flight or cabin no longer exists)`,
      );
    }
    return true;
  }

  /**
   * PENDING_PAYMENT -> CONFIRMED and the swap, in ONE transaction: the segment moves to the new flight, the
   * total follows, the old seats go back and this booking's chosen seats on the old flight are dropped
   * (they would stay taken forever, the booking stays CONFIRMED). The booking update is conditional on the
   * booking still being CONFIRMED on the old flight, so a parallel cancel or change cannot be overwritten.
   */
  private async confirmAndSwap(
    change: FlightChangeDocument | (FlightChange & { _id: Types.ObjectId }),
    now: Date,
    session: ClientSession | undefined,
    paymentId: string | null,
  ): Promise<void> {
    const booking = await this.bookings
      .findById(change.bookingId, null, { session })
      .lean()
      .exec();
    const old = booking?.segments[change.segmentIndex];
    if (
      !booking ||
      booking.status !== BookingStatus.Confirmed ||
      !old ||
      !old.flightId.equals(change.oldFlightId) ||
      old.departureUtc.getTime() <= now.getTime()
    ) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        'The booking is no longer confirmed on the flight it was changed from',
      );
    }
    // Replace only the changed leg; a round trip keeps its other leg untouched.
    const segments = booking.segments.map((s, i) =>
      i === change.segmentIndex ? change.newSegment : s,
    );
    // The accepted terms (PAY-02) follow the flight number; same airline, so the same tiers.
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
    // The swap is one conditional update: it only matches while the booking is still Confirmed and still on
    // the old flight, so a cancellation or a second change racing this one leaves exactly one winner and the
    // booking is never half changed.
    const swapped = await this.bookings
      .updateOne(
        {
          _id: booking._id,
          status: BookingStatus.Confirmed,
          [`segments.${change.segmentIndex}.flightId`]: change.oldFlightId,
        },
        { $set: set },
        { session },
      )
      .exec();
    if (swapped.modifiedCount !== 1) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        'The booking was changed by another request',
      );
    }
    const moved = await this.changes
      .updateOne(
        { _id: change._id, status: BookingStatus.PendingPayment },
        {
          $set: {
            status: BookingStatus.Confirmed,
            confirmedAt: now,
            ...(paymentId ? { paymentId: new Types.ObjectId(paymentId) } : {}),
          },
        },
        { session },
      )
      .exec();
    if (moved.modifiedCount !== 1) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.HOLD_EXPIRED,
        'The 10-minute hold on this flight change has expired',
      );
    }
    const gave = await this.inventory.releaseSeats(
      change.oldFlightId.toHexString(),
      change.oldCabinId.toHexString(),
      change.seats,
      session,
    );
    if (!gave) {
      this.logger.error(
        `Flight change ${String(change._id)}: could not give the old seats back (flight or cabin no longer exists)`,
      );
    }
    await this.seatAssignments
      .deleteMany(
        { bookingId: booking._id, flightId: change.oldFlightId },
        { session },
      )
      .exec();
    await this.notifications.notify(
      {
        userId: change.userId.toHexString(),
        type: NotificationType.BookingConfirmed,
        title: `Flight changed to ${change.newSegment.flightNumber}`,
        body:
          change.differenceMinor > 0
            ? `Your booking now flies on ${change.newSegment.flightNumber}. The fare difference was paid.`
            : change.differenceMinor < 0
              ? `Your booking now flies on ${change.newSegment.flightNumber}. The fare difference is being refunded.`
              : `Your booking now flies on ${change.newSegment.flightNumber} at the same fare.`,
        link: `/bookings/flights/${change.bookingId.toHexString()}`,
      },
      session,
    );
  }

  private invalid(message: string): AppException {
    return new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.CHANGE_NOT_ALLOWED,
      message,
    );
  }

  private toDto(c: FlightChange & { _id: Types.ObjectId }): FlightChangeDto {
    return {
      id: c._id.toHexString(),
      bookingId: c.bookingId.toHexString(),
      status: c.status,
      segmentIndex: c.segmentIndex,
      fromFlightNumber: c.oldFlightNumber,
      toFlightNumber: c.newSegment.flightNumber,
      differenceMinor: c.differenceMinor,
      newTotalMinor: c.newTotalMinor,
      currency: c.currency,
      holdExpiresAt:
        c.status === BookingStatus.PendingPayment ? c.holdExpiresAt : null,
      refundId: c.refundId ? c.refundId.toHexString() : null,
    };
  }
}
