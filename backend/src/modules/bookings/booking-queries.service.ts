import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import {
  BookingStatus,
  BookingType,
  type BookingProviderRefs,
  type BookingProviders,
  type ConfirmedFlightBooking,
  type FlightBookingsLookup,
  type LinkableBooking,
  type LinkableBookings,
  type UpcomingBookings,
} from '../../common/contracts';
import { FlightBooking } from './schemas/flight-booking.schema';
import { FlightChange } from './schemas/flight-change.schema';
import { HotelReservation } from './schemas/hotel-reservation.schema';

/** A malformed id is a caller bug: fail closed instead of answering "no bookings". */
function objectId(value: string, what: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) {
    throw new Error(`Invalid ${what} id: ${JSON.stringify(value)}`);
  }
  return new Types.ObjectId(value);
}

/**
 * Read-only booking questions other modules ask through contract tokens:
 * - UPCOMING_BOOKINGS (ACC-12): one provider covering flights and hotels
 * - FLIGHT_BOOKINGS_LOOKUP (FLT-05): who to notify when a flight's schedule changes
 * - BOOKING_PROVIDERS (ACC-15): the airlines or hotel a booking depends on
 * - LINKABLE_BOOKINGS (ITN-27): the user's own booking, to link it to an itinerary day
 */
@Injectable()
export class BookingQueriesService
  implements
    UpcomingBookings,
    FlightBookingsLookup,
    BookingProviders,
    LinkableBookings
{
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flights: Model<FlightBooking>,
    @InjectModel(HotelReservation.name)
    private readonly hotels: Model<HotelReservation>,
    @InjectModel(FlightChange.name)
    private readonly changes: Model<FlightChange>,
  ) {}

  /**
   * Bookings that must block self-deactivation (ACC-12), in both collections:
   * - Confirmed and not yet finished (a trip in progress still counts), and
   * - Pending Payment with an unexpired hold: the user may already have paid, and the webhook can
   *   confirm it at any moment, so deactivating now would leave a Confirmed booking on a closed account.
   */
  async countUpcomingConfirmed(userId: string, now: Date): Promise<number> {
    const filter = {
      userId: objectId(userId, 'user'),
      $or: [
        { status: BookingStatus.Confirmed, endsAt: { $gt: now } },
        { status: BookingStatus.PendingPayment, holdExpiresAt: { $gt: now } },
      ],
    };
    const [flights, hotels] = await Promise.all([
      this.flights.countDocuments(filter).exec(),
      this.hotels.countDocuments(filter).exec(),
    ]);
    return flights + hotels;
  }

  async providersOf(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<BookingProviderRefs | null> {
    if (!Types.ObjectId.isValid(bookingId)) return null;
    if (bookingType === BookingType.FlightChange) {
      // FLT-27: a change depends on the airline of the booking it changes.
      const change = await this.changes
        .findById(bookingId, { bookingId: 1 })
        .lean()
        .exec();
      if (!change) return null;
      return this.providersOf(
        BookingType.Flight,
        change.bookingId.toHexString(),
      );
    }
    if (bookingType === BookingType.Flight) {
      const booking = await this.flights
        .findById(bookingId, { 'segments.airlineId': 1 })
        .lean()
        .exec();
      if (!booking) return null;
      return {
        providerType: ProviderType.Airline,
        providerIds: [
          ...new Set(booking.segments.map((s) => s.airlineId.toHexString())),
        ],
      };
    }
    const reservation = await this.hotels
      .findById(bookingId, { hotelId: 1 })
      .lean()
      .exec();
    if (!reservation) return null;
    return {
      providerType: ProviderType.Hotel,
      providerIds: [reservation.hotelId.toHexString()],
    };
  }

  /** ITN-27: one of the user's own bookings; someone else's answers null, exactly like an unknown id. */
  async findOwned(
    userId: string,
    type: BookingType,
    bookingId: string,
  ): Promise<LinkableBooking | null> {
    if (!Types.ObjectId.isValid(bookingId) || !Types.ObjectId.isValid(userId)) {
      return null;
    }
    const filter = {
      _id: new Types.ObjectId(bookingId),
      userId: new Types.ObjectId(userId),
    };
    if (type === BookingType.Flight) {
      const booking = await this.flights
        .findOne(filter)
        .lean<FlightBooking & { _id: Types.ObjectId }>()
        .exec();
      if (!booking) return null;
      const outbound = booking.segments.at(0);
      return {
        type,
        id: booking._id.toHexString(),
        status: booking.status,
        reference: booking.reference ?? null,
        totalMinor: booking.totalMinor,
        currency: booking.currency,
        fromAirport: outbound?.from,
        toAirport: outbound?.to,
      };
    }
    const reservation = await this.hotels
      .findOne(filter)
      .lean<HotelReservation & { _id: Types.ObjectId }>()
      .exec();
    if (!reservation) return null;
    return {
      type,
      id: reservation._id.toHexString(),
      status: reservation.status,
      reference: reservation.reference ?? null,
      totalMinor: reservation.totalMinor,
      currency: reservation.currency,
      hotelName: reservation.hotelName,
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      nights: reservation.nights,
    };
  }

  async liveBookingsOf(
    providerType: ProviderType,
    providerId: string,
    now: Date,
    session?: ClientSession,
  ): Promise<ConfirmedFlightBooking[]> {
    const id = objectId(providerId, 'provider');
    const live = { status: BookingStatus.Confirmed, endsAt: { $gt: now } };
    const rows =
      providerType === ProviderType.Airline
        ? await this.flights
            .find({ ...live, 'segments.airlineId': id }, { userId: 1 })
            .session(session ?? null)
            .lean()
            .exec()
        : await this.hotels
            .find({ ...live, hotelId: id }, { userId: 1 })
            .session(session ?? null)
            .lean()
            .exec();
    return rows.map((b) => ({
      bookingId: b._id.toHexString(),
      userId: b.userId.toHexString(),
    }));
  }

  async confirmedBookings(flightId: string): Promise<ConfirmedFlightBooking[]> {
    const rows = await this.flights
      .find(
        {
          'segments.flightId': objectId(flightId, 'flight'),
          status: BookingStatus.Confirmed,
        },
        { userId: 1 },
      )
      .lean()
      .exec();
    return rows.map((b) => ({
      bookingId: b._id.toHexString(),
      userId: b.userId.toHexString(),
    }));
  }

  async hasEverBeenBooked(flightId: string): Promise<boolean> {
    const found = await this.flights
      .exists({
        'segments.flightId': objectId(flightId, 'flight'),
        status: { $ne: BookingStatus.Expired },
      })
      .exec();
    return found !== null;
  }

  /**
   * One pipeline update per booking, so each document changes atomically. Only bookings with a stale
   * copy match, which makes a repeat a no-op. startsAt/endsAt are re-derived from the segments in
   * order (outbound first), the same way the FLT-22 hold sets them.
   */
  async syncFlightTimes(
    flightId: string,
    departureUtc: Date,
    arrivalUtc: Date,
  ): Promise<number> {
    const id = objectId(flightId, 'flight');
    const res = await this.flights
      .updateMany(
        {
          status: {
            $in: [BookingStatus.PendingPayment, BookingStatus.Confirmed],
          },
          segments: {
            $elemMatch: {
              flightId: id,
              $or: [
                { departureUtc: { $ne: departureUtc } },
                { arrivalUtc: { $ne: arrivalUtc } },
              ],
            },
          },
        },
        [
          {
            $set: {
              segments: {
                $map: {
                  input: '$segments',
                  as: 's',
                  in: {
                    $cond: [
                      { $eq: ['$$s.flightId', id] },
                      {
                        $mergeObjects: ['$$s', { departureUtc, arrivalUtc }],
                      },
                      '$$s',
                    ],
                  },
                },
              },
            },
          },
          {
            $set: {
              startsAt: { $arrayElemAt: ['$segments.departureUtc', 0] },
              endsAt: { $arrayElemAt: ['$segments.arrivalUtc', -1] },
            },
          },
        ],
        // Mongoose 9 rejects pipeline updates unless they are enabled per call.
        { updatePipeline: true },
      )
      .exec();
    return res.modifiedCount;
  }
}
