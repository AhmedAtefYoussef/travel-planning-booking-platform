import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, type QueryFilter } from 'mongoose';
import { assertProviderScope } from '../../common/auth/access';
import { AuthUser, ProviderType } from '../../common/auth/auth.types';
import {
  FLIGHT_BOOKINGS_LOOKUP,
  REFERENCE_SERVICE,
  type Airport,
  type FlightBookingsLookup,
  type ReferenceService,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import {
  PAGE_SIZE,
  skipFor,
  toPage,
  type Page,
} from '../../common/pagination/pagination';
import { AirlinesService } from './airlines.service';
import type { AirlineFlightsQueryDto } from './dto/airline-flights.dto';
import type { CreateCabinDto, UpdateCabinDto } from './dto/cabin.dto';
import type {
  CreateFlightDto,
  FlightDetailsDto,
  FlightDto,
  UpdateFlightDto,
} from './dto/flight.dto';
import { FlightScheduleNotifier } from './flight-schedule-notifier';
import {
  localDateAt,
  resolveSchedule,
  wallClock,
  type ResolvedSchedule,
} from './flight-schedule';
import { buildCabinChange } from './cabin-change';
import { toFlightDto, type AirportZones } from './flight-view';
import {
  Flight,
  FlightStatus,
  type FlightDocument,
} from './schemas/flight.schema';

/**
 * Flights (FLT-03, GEN-06). All rules are enforced here (GEN-13):
 *  - the caller is an airline moderator and the flight belongs to their assigned airline (ACC-11);
 *  - both airports are in the seeded list (FLT-02) and differ;
 *  - local wall times become UTC with each airport's IANA zone; non-existent or repeated DST times
 *    are rejected (ADR-0004);
 *  - arrival is after departure (compared in UTC) and departure is in the future;
 *  - one flight number per airline per local departure date (unique index -> 409 DUPLICATE_KEY).
 */
@Injectable()
export class FlightsService {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @Inject(REFERENCE_SERVICE) private readonly reference: ReferenceService,
    private readonly airlines: AirlinesService,
    private readonly scheduleNotifier: FlightScheduleNotifier,
    @Optional()
    @Inject(FLIGHT_BOOKINGS_LOOKUP)
    private readonly bookings?: FlightBookingsLookup,
  ) {}

  /**
   * FLT-03: create a Scheduled flight with no cabins yet (FLT-04 adds them). Local times become UTC at
   * each airport's zone; the local departure date is stored so a flight number is unique per airline
   * per local date (409 DUPLICATE_KEY).
   */
  async create(
    user: AuthUser,
    dto: CreateFlightDto,
    now: Date = new Date(),
  ): Promise<FlightDto> {
    const airlineId = this.assignedAirlineId(user);
    // 404 if the moderator's airline no longer exists, 403 if it is deactivated (ACC-15).
    await this.airlines.loadActive(airlineId);

    const [fromAirport, toAirport] = await Promise.all([
      this.reference.getAirport(dto.from),
      this.reference.getAirport(dto.to),
    ]);
    const { from, to, departureUtc, arrivalUtc } = resolveSchedule(
      {
        fromCode: dto.from,
        toCode: dto.to,
        from: fromAirport,
        to: toAirport,
        departureLocal: dto.departureLocal,
        arrivalLocal: dto.arrivalLocal,
      },
      now,
    );

    // The local calendar date at the departure airport backs the FLT-03 uniqueness rule.
    const departureLocalDate = localDateAt(departureUtc, from.timeZone);
    const flight = await this.flights
      .create({
        airlineId,
        flightNumber: dto.flightNumber,
        from: from.iataCode,
        to: to.iataCode,
        departureUtc,
        arrivalUtc,
        departureLocalDate,
        status: FlightStatus.Scheduled,
        cabins: [],
      })
      .catch((err: unknown) => {
        throw flightNumberTaken(err, dto.flightNumber, departureLocalDate);
      });
    return toFlightDto(flight, zonesOf(from, to));
  }

  /**
   * FLT-05: edit a Scheduled flight's departure/arrival times, and its airports while the flight has
   * never had a booking. Times not sent keep their local wall-clock time (at the new airport if it
   * changed). Same checks as creating (FLT-03): seeded, different airports; real local times; future
   * departure; arrival after departure. The save is one conditional update: it only applies if the
   * flight is still Scheduled, still has the departure we validated against and, when airports
   * change, still has no seat taken, so a booking made at the same moment cannot slip through.
   * A time change notifies users with Confirmed bookings (FlightScheduleNotifier).
   *
   * Steps: permission -> airports editable -> new UTC schedule -> persist -> sync bookings, notify.
   */
  async update(
    user: AuthUser,
    flightId: string,
    dto: UpdateFlightDto,
    now: Date = new Date(),
  ): Promise<FlightDto> {
    const flight = await this.loadEditable(user, flightId);
    assertFlightEditSent(dto);

    // `??` also covers null, as a second line of defence behind the DTO (which rejects it).
    const fromCode = dto.from ?? flight.from;
    const toCode = dto.to ?? flight.to;
    const airportsChanged = fromCode !== flight.from || toCode !== flight.to;
    if (airportsChanged) await this.assertAirportsEditable(flight);

    const schedule = await this.newSchedule(flight, dto, fromCode, toCode, now);
    const timesChanged =
      schedule.departureUtc.getTime() !== flight.departureUtc.getTime() ||
      schedule.arrivalUtc.getTime() !== flight.arrivalUtc.getTime();
    if (!timesChanged && !airportsChanged) {
      // Repeating an edit whose booking sync failed finishes that sync (no-op when already in sync).
      await this.scheduleNotifier.syncBookings(
        flight._id.toHexString(),
        flight.departureUtc,
        flight.arrivalUtc,
      );
      return this.view(flight);
    }

    const updated = await this.saveSchedule(flight, schedule, airportsChanged);
    const dtoOut = toFlightDto(updated, zonesOf(schedule.from, schedule.to));
    if (timesChanged) await this.syncAndNotify(updated, dtoOut);
    return dtoOut;
  }

  /** FLT-05: airports are locked once any seat is taken or the flight ever had a booking. */
  private async assertAirportsEditable(flight: FlightDocument): Promise<void> {
    const taken = seatsTaken(flight);
    if (taken > 0) throw airportsLocked(taken);
    // The workbook says "once the flight has any booking": a booking that was later cancelled still
    // counts, so ask the bookings module (through its contract) rather than only reading seat counts.
    // An expired unpaid hold never became a booking, so the lookup ignores it.
    if (await this.bookings?.hasEverBeenBooked(flight._id.toHexString()))
      throw airportsHadBookings();
  }

  /**
   * The edited schedule in UTC. Times not sent keep their wall-clock time at the old airports; every
   * FLT-03 check runs (see resolveSchedule).
   */
  private async newSchedule(
    flight: FlightDocument,
    dto: UpdateFlightDto,
    fromCode: string,
    toCode: string,
    now: Date,
  ): Promise<ResolvedSchedule> {
    const [oldFrom, oldTo, from, to] = await Promise.all([
      this.reference.getAirport(flight.from),
      this.reference.getAirport(flight.to),
      this.reference.getAirport(fromCode),
      this.reference.getAirport(toCode),
    ]);
    if (!oldFrom || !oldTo)
      throw new Error(`Reference airport missing for flight ${flight.id}`);
    return resolveSchedule(
      {
        fromCode,
        toCode,
        from,
        to,
        departureLocal:
          dto.departureLocal ??
          wallClock(flight.departureUtc, oldFrom.timeZone),
        arrivalLocal:
          dto.arrivalLocal ?? wallClock(flight.arrivalUtc, oldTo.timeZone),
      },
      now,
    );
  }

  /** One conditional write (see `update`); explains a lost race with the matching 409. */
  private async saveSchedule(
    flight: FlightDocument,
    schedule: ResolvedSchedule,
    airportsChanged: boolean,
  ): Promise<FlightDocument> {
    const { from, to, departureUtc, arrivalUtc } = schedule;
    const newLocalDate = localDateAt(departureUtc, from.timeZone);
    const updated = await this.flights
      .findOneAndUpdate(
        {
          _id: flight._id,
          status: FlightStatus.Scheduled,
          // The departure we validated against, and still in the future (FLT-30, see addCabin).
          departureUtc: { $eq: flight.departureUtc, $gt: new Date() },
          arrivalUtc: flight.arrivalUtc,
          from: flight.from,
          to: flight.to,
          ...(airportsChanged ? NO_SEAT_TAKEN : {}),
        },
        {
          $set: {
            from: from.iataCode,
            to: to.iataCode,
            departureUtc,
            arrivalUtc,
            departureLocalDate: newLocalDate,
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .exec()
      .catch((err: unknown) => {
        throw flightNumberTaken(err, flight.flightNumber, newLocalDate);
      });
    if (!updated) throw await this.whyScheduleNotSaved(flight, airportsChanged);
    return updated;
  }

  /** Re-reads the flight after a failed conditional update to pick the right 409. */
  private async whyScheduleNotSaved(
    flight: FlightDocument,
    airportsChanged: boolean,
  ): Promise<AppException> {
    const current = await this.flights.findById(flight._id).exec();
    if (!current || current.status !== FlightStatus.Scheduled)
      return notScheduled();
    if (current.departureUtc <= new Date()) return alreadyDeparted();
    if (airportsChanged) {
      const taken = seatsTaken(current);
      if (taken > 0) return airportsLocked(taken);
      if (await this.bookings?.hasEverBeenBooked(current._id.toHexString()))
        return airportsHadBookings();
    }
    return new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.CONFLICT,
      'The flight changed while you were editing it; reload it and try again',
    );
  }

  /**
   * FLT-05 ordering: the bookings' times are synced FIRST (a failure fails the request, so the edit
   * can be repeated to finish it), then Confirmed bookings' users are notified.
   */
  private async syncAndNotify(
    updated: FlightDocument,
    dtoOut: FlightDto,
  ): Promise<void> {
    await this.scheduleNotifier.syncBookings(
      dtoOut.id,
      updated.departureUtc,
      updated.arrivalUtc,
    );
    await this.scheduleNotifier.timesChanged({
      flightId: dtoOut.id,
      flightNumber: dtoOut.flightNumber,
      from: dtoOut.departure.airport,
      to: dtoOut.arrival.airport,
      departureLocal: dtoOut.departure.local,
      arrivalLocal: dtoOut.arrival.local,
    });
  }

  /**
   * FLT-04: add one cabin category. The "class not present yet" check and the insert are one atomic
   * update, so two parallel requests can never create the same class twice.
   */
  async addCabin(
    user: AuthUser,
    flightId: string,
    dto: CreateCabinDto,
  ): Promise<FlightDto> {
    const flight = await this.loadEditable(user, flightId);
    if (flight.cabins.some((c) => c.class === dto.class)) {
      throw cabinExists(dto.class);
    }
    const updated = await this.flights
      .findOneAndUpdate(
        {
          _id: flight._id,
          status: FlightStatus.Scheduled,
          // FLT-30: re-checked in the write itself, so a departure between the read and the write
          // (before the status job runs) cannot slip through.
          departureUtc: { $gt: new Date() },
          'cabins.class': { $ne: dto.class },
        },
        {
          $push: {
            cabins: {
              class: dto.class,
              totalSeats: dto.totalSeats,
              seatsAvailable: dto.totalSeats,
              priceMinor: dto.priceMinor,
              freeBags: dto.freeBags,
              maxKgPerBag: dto.maxKgPerBag,
            },
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!updated) {
      // Lost a race: another request added this class, the flight departed, or it stopped being
      // Scheduled.
      const now = await this.flights.findById(flight._id).exec();
      if (now?.cabins.some((c) => c.class === dto.class))
        throw cabinExists(dto.class);
      if (now && now.status === FlightStatus.Scheduled) throw alreadyDeparted();
      throw notScheduled();
    }
    return this.view(updated);
  }

  /**
   * FLT-04 / FLT-05: change seats, price or baggage of one cabin. Seats booked or held are
   * totalSeats - seatsAvailable (ADR-0002); totalSeats can never go below them. The new total and
   * the matching seatsAvailable change are applied in one conditional update, so a seat hold made
   * at the same moment cannot push seatsAvailable below zero. Price changes do not touch existing
   * bookings, which keep the fare they paid (FLT-05).
   */
  async updateCabin(
    user: AuthUser,
    flightId: string,
    cabinId: string,
    dto: UpdateCabinDto,
  ): Promise<FlightDto> {
    const flight = await this.loadEditable(user, flightId);
    const cabin = flight.cabins.find((c) => c._id.toHexString() === cabinId);
    if (!cabin) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Cabin not found on this flight',
      );
    }
    assertCabinEditSent(dto);
    const taken = cabin.totalSeats - cabin.seatsAvailable;
    if (dto.totalSeats != null && dto.totalSeats < taken) {
      throw seatsBelowTaken(cabin.class, dto.totalSeats, taken);
    }

    const change = buildCabinChange(dto, cabin);
    // Nothing actually changes (e.g. the same seat count was sent): return the flight as it is.
    if (Object.keys(change.update.$set).length === 0) return this.view(flight);

    const updated = await this.flights
      .findOneAndUpdate(
        {
          _id: flight._id,
          status: FlightStatus.Scheduled,
          departureUtc: { $gt: new Date() }, // FLT-30, see addCabin
          cabins: { $elemMatch: change.elem },
        },
        change.update,
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!updated) throw await this.whyCabinNotSaved(flight, cabin, dto);
    return this.view(updated);
  }

  /** Re-reads the flight after a failed conditional cabin update to pick the right 409. */
  private async whyCabinNotSaved(
    flight: FlightDocument,
    cabin: FlightDocument['cabins'][number],
    dto: UpdateCabinDto,
  ): Promise<AppException> {
    const now = await this.flights.findById(flight._id).exec();
    const current = now?.cabins.find((c) => c._id.equals(cabin._id));
    if (!now || now.status !== FlightStatus.Scheduled) return notScheduled();
    if (now.departureUtc <= new Date()) return alreadyDeparted();
    if (current && dto.totalSeats != null) {
      const takenNow = current.totalSeats - current.seatsAvailable;
      if (dto.totalSeats < takenNow)
        return seatsBelowTaken(current.class, dto.totalSeats, takenNow);
    }
    return new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.CONFLICT,
      'The cabin changed while you were editing it; reload and try again',
    );
  }

  /**
   * FLT-17: public flight details. Any flight can be opened (a traveller may look up a past or
   * cancelled trip), and `bookable` tells the page whether it can still be booked: Scheduled, not
   * yet departed (FLT-30) and its airline active (ACC-15).
   */
  async details(
    flightId: string,
    now: Date = new Date(),
  ): Promise<FlightDetailsDto> {
    const flight = await this.flights.findById(flightId).exec();
    if (!flight) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Flight not found',
      );
    }
    const [base, airline] = await Promise.all([
      this.view(flight),
      this.airlines.load(flight.airlineId),
    ]);
    const extra = airline.policy?.extraBaggage;
    return {
      ...base,
      airline: {
        id: airline.id,
        name: airline.name,
        code: airline.code,
        logoUrl: airline.logoUrl ?? null,
        isActive: airline.isActive,
      },
      extraBaggage: extra
        ? {
            pricePerBagMinor: extra.pricePerBagMinor,
            maxExtraBagsPerPassenger: extra.maxExtraBagsPerPassenger,
          }
        : null,
      cancellationTiers: [...(airline.policy?.cancellationTiers ?? [])]
        .sort((a, b) => a.daysBefore - b.daysBefore)
        .map((t) => ({
          daysBefore: t.daysBefore,
          refundPercent: t.refundPercent,
        })),
      bookable:
        flight.status === FlightStatus.Scheduled &&
        flight.departureUtc > now &&
        airline.isActive,
    };
  }

  /**
   * FLT-03 / FE-07: the flights of one airline for its moderator's dashboard, 10 per page (GEN-05),
   * soonest departure first, with local times (GEN-06). Only the moderator assigned to this airline
   * may list them (403 otherwise, ACC-11); a missing airline is 404, a deactivated one still lists.
   */
  async listForAirline(
    user: AuthUser,
    airlineId: string,
    query: AirlineFlightsQueryDto,
  ): Promise<Page<FlightDto>> {
    assertProviderScope(user, ProviderType.Airline, airlineId);
    // 404 if the moderator's airline was removed (deactivated airlines still list their flights).
    const airline = await this.airlines.load(airlineId);
    // Built from the stored airline and the enum's own values, so no request value reaches the query
    // (CodeQL js/sql-injection), even though both were validated already.
    const filter: QueryFilter<Flight> = { airlineId: airline._id };
    const status = Object.values(FlightStatus).find((s) => s === query.status);
    if (status) filter.status = status;
    const [docs, total] = await Promise.all([
      this.flights
        .find(filter)
        .sort({ departureUtc: 1, _id: 1 })
        .skip(skipFor(query.page))
        .limit(PAGE_SIZE)
        .exec(),
      this.flights.countDocuments(filter).exec(),
    ]);
    const zones = await this.zonesFor(docs);
    return toPage(
      docs.map((d) => toFlightDto(d, zones)),
      total,
      query.page,
    );
  }

  /** Time zones for every airport on a page of flights, each looked up once. */
  private async zonesFor(flights: FlightDocument[]): Promise<AirportZones> {
    const codes = [...new Set(flights.flatMap((f) => [f.from, f.to]))];
    const airports = await Promise.all(
      codes.map((c) => this.reference.getAirport(c)),
    );
    const missing = codes.filter((_, i) => !airports[i]);
    if (missing.length)
      throw new Error(`Reference airport missing: ${missing.join(', ')}`);
    return zonesOf(...(airports as Airport[]));
  }

  /**
   * A flight the caller may change: exists (404), belongs to their airline (403), the airline is
   * active (403, ACC-15), Scheduled (409).
   */
  private async loadEditable(
    user: AuthUser,
    flightId: string,
  ): Promise<FlightDocument> {
    const flight = await this.flights.findById(flightId).exec();
    if (!flight) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Flight not found',
      );
    }
    assertProviderScope(user, ProviderType.Airline, flight.airlineId);
    if (flight.status !== FlightStatus.Scheduled) throw notScheduled();
    // FLT-30: a flight whose departure has passed is Departed even before the status job runs.
    if (flight.departureUtc <= new Date()) throw alreadyDeparted();
    // ACC-15: a deactivated airline's flights cannot be changed.
    await this.airlines.loadActive(flight.airlineId);
    return flight;
  }

  /** GEN-06 response with both airports' zones from the reference data. */
  private async view(flight: FlightDocument): Promise<FlightDto> {
    const [from, to] = await Promise.all([
      this.reference.getAirport(flight.from),
      this.reference.getAirport(flight.to),
    ]);
    if (!from || !to)
      throw new Error(`Reference airport missing for flight ${flight.id}`);
    return toFlightDto(flight, zonesOf(from, to));
  }

  /** The airline a moderator manages (brief section 4: exactly one assigned provider). */
  private assignedAirlineId(user: AuthUser): Types.ObjectId {
    const provider = user.assignedProvider;
    if (
      provider?.type !== ProviderType.Airline ||
      !Types.ObjectId.isValid(provider.providerId)
    ) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'Only an airline moderator with an assigned airline can manage flights',
      );
    }
    return new Types.ObjectId(provider.providerId);
  }
}

/** FLT-05: an edit must change something. */
function assertFlightEditSent(dto: UpdateFlightDto): void {
  const sent = [dto.from, dto.to, dto.departureLocal, dto.arrivalLocal];
  if (sent.every((v) => v == null)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.BAD_REQUEST,
      'Send at least one of from, to, departureLocal or arrivalLocal',
    );
  }
}

/** FLT-05: a cabin edit must change something. */
function assertCabinEditSent(dto: UpdateCabinDto): void {
  const sent = [dto.totalSeats, dto.priceMinor, dto.freeBags, dto.maxKgPerBag];
  if (sent.every((v) => v == null)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.BAD_REQUEST,
      'Send at least one of totalSeats, priceMinor, freeBags or maxKgPerBag',
    );
  }
}

/** Booked + held seats over all cabins (ADR-0002: totalSeats - seatsAvailable). */
function seatsTaken(flight: Pick<Flight, 'cabins'>): number {
  return flight.cabins.reduce(
    (sum, c) => sum + (c.totalSeats - c.seatsAvailable),
    0,
  );
}

/** Database form of seatsTaken(flight) === 0, used in the conditional airport update. */
const NO_SEAT_TAKEN = {
  $expr: {
    $allElementsTrue: [
      {
        $map: {
          input: '$cabins',
          in: { $eq: ['$$this.totalSeats', '$$this.seatsAvailable'] },
        },
      },
    ],
  },
};

/**
 * FLT-03: turns a duplicate-key error on the airline + flight number + local date index into one
 * 409 DUPLICATE_KEY on `flightNumber` (the index's own fields are internal). Anything else is rethrown.
 */
function flightNumberTaken(
  err: unknown,
  flightNumber: string,
  localDate: string,
): unknown {
  const e = err as { code?: unknown; keyPattern?: Record<string, unknown> };
  if (e?.code !== 11000 || !e.keyPattern?.flightNumber) return err;
  const message = `Flight ${flightNumber} is already scheduled by this airline on ${localDate}`;
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.DUPLICATE_KEY,
    message,
    [{ field: 'flightNumber', message }],
  );
}

function airportsLocked(taken: number): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CONFLICT,
    `Airports cannot be changed once the flight has bookings (${taken} seat(s) booked or held) (FLT-05)`,
  );
}

function airportsHadBookings(): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CONFLICT,
    'Airports cannot be changed once the flight has had a booking, even a cancelled one (FLT-05)',
  );
}

function zonesOf(...airports: Airport[]): AirportZones {
  return new Map(airports.map((a) => [a.iataCode, a.timeZone]));
}

function cabinExists(cabinClass: string): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CONFLICT,
    `This flight already has a ${cabinClass} cabin; edit it instead`,
  );
}

function alreadyDeparted(): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CONFLICT,
    'This flight has already departed and can no longer be changed (FLT-30)',
  );
}

function notScheduled(): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CONFLICT,
    'Only Scheduled flights can be changed (FLT-30)',
  );
}

function seatsBelowTaken(
  cabinClass: string,
  requested: number,
  taken: number,
): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.CONFLICT,
    `Cannot reduce ${cabinClass} to ${requested} seats: ${taken} are already booked or held`,
  );
}
