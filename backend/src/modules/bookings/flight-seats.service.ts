import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { assertOwner } from '../../common/auth/access';
import type { AuthUser } from '../../common/auth/auth.types';
import {
  BookingStatus,
  FLIGHT_INVENTORY,
  type FlightInventory,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { SeatMapDto, SelectSeatDto } from './dto/seat.dto';
import { seatLabels } from './seat-layout';
import { FlightBooking, PassengerType } from './schemas/flight-booking.schema';
import { SeatAssignment } from './schemas/seat-assignment.schema';

const DUPLICATE_KEY = 11000;

const notFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    'Flight booking not found',
  );
const conflict = (code: ErrorCode, message: string) =>
  new AppException(HttpStatus.CONFLICT, code, message);

/**
 * FLT-28 (bonus): seat selection. The seat map is the cabin's capacity laid out in rows of A-F. A user
 * picks a seat per passenger and segment while the booking is awaiting payment (hold not expired) or
 * confirmed (flight not departed). Concurrency is settled by the two unique indexes of
 * flight_seat_assignments, so two bookings can never end up with the same seat. A seat whose booking
 * has since expired or been cancelled is released lazily, just before the seat is offered or taken.
 */
@Injectable()
export class FlightSeatsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly bookings: Model<FlightBooking>,
    @InjectModel(SeatAssignment.name)
    private readonly seats: Model<SeatAssignment>,
    @Inject(FLIGHT_INVENTORY) private readonly inventory: FlightInventory,
  ) {}

  /** The seat map of one segment: free seats, seats of other bookings, and the caller's own picks. */
  async seatMap(
    user: AuthUser,
    bookingId: string,
    segmentIndex: number,
    now = new Date(),
  ): Promise<SeatMapDto> {
    const booking = await this.ownBooking(user, bookingId);
    const segment = booking.segments[segmentIndex];
    if (!segment) throw notFound();
    const cabin = await this.inventory.getBookableCabin(
      segment.flightId.toHexString(),
      segment.cabinId.toHexString(),
      now,
    );
    if (!cabin) {
      throw conflict(
        ErrorCode.CONFLICT,
        'This flight is no longer open for seat selection',
      );
    }
    await this.releaseStale(segment.flightId, segment.cabinId, now);
    const rows = await this.seats
      .find({ flightId: segment.flightId, cabinId: segment.cabinId })
      .lean()
      .exec();
    const mine = rows.filter((r) => r.bookingId.equals(booking._id));
    const takenByOthers = new Set(
      rows.filter((r) => !r.bookingId.equals(booking._id)).map((r) => r.seat),
    );
    const all = seatLabels(cabin.totalSeats);
    return {
      segmentIndex,
      cabinClass: segment.cabinClass,
      totalSeats: cabin.totalSeats,
      available: all.filter(
        (s) => !takenByOthers.has(s) && !mine.some((m) => m.seat === s),
      ),
      taken: all.filter((s) => takenByOthers.has(s)),
      mine: mine
        .map((m) => ({ passengerIndex: m.passengerIndex, seat: m.seat }))
        .sort((a, b) => a.passengerIndex - b.passengerIndex),
    };
  }

  /** Picks or changes one passenger's seat; 409 SEAT_TAKEN when another booking holds it. */
  async select(
    user: AuthUser,
    bookingId: string,
    dto: SelectSeatDto,
    now = new Date(),
  ): Promise<SeatMapDto> {
    const booking = await this.ownBooking(user, bookingId);
    const segment = booking.segments[dto.segmentIndex];
    const passenger = booking.passengers[dto.passengerIndex];
    if (!segment || !passenger) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_FAILED,
        'Validation failed',
        [
          {
            field: segment ? 'passengerIndex' : 'segmentIndex',
            message: 'no such segment or passenger in this booking',
          },
        ],
      );
    }
    const holding =
      booking.status === BookingStatus.PendingPayment &&
      booking.holdExpiresAt > now;
    const confirmed =
      booking.status === BookingStatus.Confirmed && segment.departureUtc > now;
    if (!holding && !confirmed) {
      throw conflict(
        ErrorCode.INVALID_STATE_TRANSITION,
        'Seats can be chosen while the booking awaits payment or is confirmed and the flight has not departed',
      );
    }
    if (passenger.type === PassengerType.Infant) {
      throw conflict(
        ErrorCode.CONFLICT,
        'An infant travels on a lap and has no seat of its own',
      );
    }
    const cabin = await this.inventory.getBookableCabin(
      segment.flightId.toHexString(),
      segment.cabinId.toHexString(),
      now,
    );
    if (!cabin || !seatLabels(cabin.totalSeats).includes(dto.seat)) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.VALIDATION_FAILED,
        'Validation failed',
        [{ field: 'seat', message: 'this seat does not exist in the cabin' }],
      );
    }
    // The index comes from the stored passenger list, not from the request, so no request value
    // reaches the query unchecked (CodeQL js/sql-injection).
    const passengerIndex = booking.passengers.indexOf(passenger);
    await this.releaseStale(segment.flightId, segment.cabinId, now);
    try {
      await this.seats
        .findOneAndUpdate(
          {
            bookingId: booking._id,
            flightId: segment.flightId,
            passengerIndex,
          },
          { $set: { cabinId: segment.cabinId, seat: dto.seat } },
          { upsert: true },
        )
        .exec();
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) {
        throw conflict(
          ErrorCode.SEAT_TAKEN,
          `Seat ${dto.seat} is already taken; choose another`,
        );
      }
      throw error;
    }
    return this.seatMap(user, bookingId, dto.segmentIndex, now);
  }

  /** ACC-11: the caller's own booking; anyone else's is the same 404 as an unknown id. */
  private async ownBooking(user: AuthUser, id: string) {
    const booking = Types.ObjectId.isValid(id)
      ? await this.bookings.findById(id).lean().exec()
      : null;
    if (!booking) throw notFound();
    assertOwner(user, booking.userId, {
      notFound: true,
      notFoundMessage: notFound().message,
    });
    return booking;
  }

  /** Frees the seats of bookings that expired or were cancelled, so they can be chosen again. */
  private async releaseStale(
    flightId: Types.ObjectId,
    cabinId: Types.ObjectId,
    now: Date,
  ): Promise<void> {
    const rows = await this.seats.find({ flightId, cabinId }).lean().exec();
    if (rows.length === 0) return;
    const ids = [...new Set(rows.map((r) => r.bookingId.toHexString()))];
    const active = await this.bookings
      .find({
        _id: { $in: ids },
        $or: [
          {
            status: { $in: [BookingStatus.Confirmed, BookingStatus.Completed] },
          },
          {
            status: BookingStatus.PendingPayment,
            holdExpiresAt: { $gt: now },
          },
        ],
      })
      .select('_id')
      .lean()
      .exec();
    const alive = new Set(active.map((b) => b._id.toHexString()));
    const stale = ids.filter((id) => !alive.has(id));
    if (stale.length > 0) {
      await this.seats
        .deleteMany({ flightId, cabinId, bookingId: { $in: stale } })
        .exec();
    }
  }
}
