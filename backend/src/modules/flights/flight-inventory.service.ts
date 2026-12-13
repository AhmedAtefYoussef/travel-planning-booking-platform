import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import type {
  AirlinePolicySnapshot,
  BookableCabin,
  FlightInventory,
} from '../../common/contracts';
import { Airline } from './schemas/airline.schema';
import { Flight, FlightStatus } from './schemas/flight.schema';

/**
 * FLIGHT_INVENTORY (FLT-22, ADR-0002): the only way other modules touch seat counters.
 *
 * `seatsAvailable` already means total - booked - held. A hold takes seats with ONE conditional update
 * (`seatsAvailable >= n` in the filter, `$inc: -n` in the update), so the check and the decrement can
 * never interleave with another request: concurrent holds can never take more seats than exist.
 */
@Injectable()
export class FlightInventoryService implements FlightInventory {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
  ) {}

  /** FLT-22: the cabin with its fare, seats and why it cannot be booked (null reason = bookable). */
  async getBookableCabin(
    flightId: string,
    cabinId: string,
    now: Date,
  ): Promise<BookableCabin | null> {
    if (!Types.ObjectId.isValid(flightId) || !Types.ObjectId.isValid(cabinId)) {
      return null;
    }
    const flight = await this.flights.findById(flightId).lean().exec();
    const cabin = flight?.cabins.find((c) => c._id.toHexString() === cabinId);
    if (!flight || !cabin) return null;
    const airline = await this.airlines
      .findById(flight.airlineId)
      .lean()
      .exec();

    const unavailableReason = unavailableReasonOf(flight, airline, now);
    const extra = airline?.policy?.extraBaggage;
    return {
      flightId,
      airlineId: flight.airlineId.toHexString(),
      flightNumber: flight.flightNumber,
      from: flight.from,
      to: flight.to,
      departureUtc: flight.departureUtc,
      arrivalUtc: flight.arrivalUtc,
      departureLocalDate: flight.departureLocalDate,
      cabinId,
      cabinClass: cabin.class,
      fareMinor: cabin.priceMinor,
      seatsAvailable: cabin.seatsAvailable,
      totalSeats: cabin.totalSeats,
      extraBaggage: extra
        ? {
            pricePerBagMinor: extra.pricePerBagMinor,
            maxExtraBagsPerPassenger: extra.maxExtraBagsPerPassenger,
          }
        : null,
      maxKgPerBag: cabin.maxKgPerBag,
      unavailableReason,
    };
  }

  async getAirlinePolicy(
    flightId: string,
    cabinId: string,
  ): Promise<AirlinePolicySnapshot | null> {
    if (!Types.ObjectId.isValid(flightId) || !Types.ObjectId.isValid(cabinId)) {
      return null;
    }
    const flight = await this.flights.findById(flightId).lean().exec();
    const cabin = flight?.cabins.find((c) => c._id.toHexString() === cabinId);
    if (!flight || !cabin) return null;
    const airline = await this.airlines
      .findById(flight.airlineId)
      .lean()
      .exec();
    if (!airline) return null;
    const extra = airline.policy?.extraBaggage;
    return {
      airlineId: airline._id.toHexString(),
      airlineName: airline.name,
      airlineCode: airline.code,
      flightNumber: flight.flightNumber,
      cabinClass: cabin.class,
      freeBags: cabin.freeBags,
      maxKgPerBag: cabin.maxKgPerBag,
      // Sorted, so a stored reordering never changes the version of the same terms (PAY-02).
      cancellationTiers: [...(airline.policy?.cancellationTiers ?? [])]
        .sort((a, b) => a.daysBefore - b.daysBefore)
        .map((t) => ({
          daysBefore: t.daysBefore,
          refundPercent: t.refundPercent,
        })),
      extraBaggage: extra
        ? {
            pricePerBagMinor: extra.pricePerBagMinor,
            maxExtraBagsPerPassenger: extra.maxExtraBagsPerPassenger,
          }
        : null,
    };
  }

  async reserveSeats(
    flightId: string,
    cabinId: string,
    seats: number,
    session?: ClientSession,
  ): Promise<boolean> {
    const res = await this.flights
      .updateOne(
        {
          _id: new Types.ObjectId(flightId),
          status: FlightStatus.Scheduled,
          cabins: {
            $elemMatch: {
              _id: new Types.ObjectId(cabinId),
              seatsAvailable: { $gte: seats },
            },
          },
        },
        { $inc: { 'cabins.$.seatsAvailable': -seats } },
        { session },
      )
      .exec();
    return res.modifiedCount === 1;
  }

  async releaseSeats(
    flightId: string,
    cabinId: string,
    seats: number,
    session?: ClientSession,
  ): Promise<boolean> {
    // Exactly-once is the caller's job: bookings release inside the same transaction as the
    // status-conditioned PENDING_PAYMENT -> EXPIRED (or CONFIRMED -> CANCELLED) transition, so only the
    // writer that wins the transition gives the seats back.
    const res = await this.flights
      .updateOne(
        {
          _id: new Types.ObjectId(flightId),
          'cabins._id': new Types.ObjectId(cabinId),
        },
        { $inc: { 'cabins.$.seatsAvailable': seats } },
        { session },
      )
      .exec();
    return res.matchedCount === 1;
  }
}

/** Why a flight cannot be booked now (FLT-30 status/departure, ACC-15 inactive airline), or null. */
function unavailableReasonOf(
  flight: Pick<Flight, 'status' | 'flightNumber' | 'departureUtc'>,
  airline: Pick<Airline, 'isActive'> | null,
  now: Date,
): string | null {
  if (flight.status !== FlightStatus.Scheduled)
    return `Flight ${flight.flightNumber} is ${flight.status.toLowerCase()} and cannot be booked`;
  if (flight.departureUtc <= now)
    return `Flight ${flight.flightNumber} has already departed`;
  if (!airline?.isActive)
    return `The airline of flight ${flight.flightNumber} is not taking bookings`;
  return null;
}
