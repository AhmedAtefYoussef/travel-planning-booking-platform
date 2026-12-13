import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  REFERENCE_SERVICE,
  type Airport,
  type CabinClass,
  type FlightSearchQuery,
  type FlightSearchResult,
  type FlightsSearch,
  type ReferenceService,
} from '../../common/contracts';
import {
  ValidationFailedException,
  type FieldError,
} from '../../common/errors/app.exception';
import { InvalidInputError } from '../../common/errors/invalid-input.error';
import { type Page, toPage } from '../../common/pagination/pagination';
import {
  durationMinutes,
  localDayRangeUtc,
  utcToLocalIso,
} from '../../common/utils/dates';
import type {
  FlightSearchResultDto,
  FlightSort,
} from './dto/flight-search.dto';
import { buildSearchPipeline, type SearchRow } from './flight-search-pipeline';
import { partyErrors, priceParty, type Party } from './flight-pricing';
import { CABIN_CLASSES, Flight } from './schemas/flight.schema';

/** What every search needs (FLT-11, FLT-12, FLT-15). */
export interface SearchCriteria {
  from: string;
  to: string;
  /** Local calendar date at the departure airport, YYYY-MM-DD. */
  departureDate: string;
  /** FLT-12: adults and children need a seat; infants pay 10% and sit on a lap. */
  party: Party;
  /** FLT-12 c: only this cabin class. */
  cabinClass?: CabinClass;
  page: number;
  /** FLT-15: inclusive range on the fare per passenger (the cabin price), minor units. */
  minPriceMinor?: number;
  maxPriceMinor?: number;
  /** FLT-15; default 'departure'. */
  sort?: FlightSort;
}

/**
 * FLT-11 one-way flight search, also exposed to other modules as FLIGHTS_SEARCH (itineraries ITN-26,
 * round trips FLT-12). Returns one row per flight AND cabin, so the user picks both at once.
 * A row appears only when (all enforced in the database query):
 *  - the route matches and the flight is Scheduled (FLT-30) and has not departed yet;
 *  - it departs on the requested local date at the departure airport (localDayRangeUtc, GEN-06);
 *  - its airline is active (ACC-15, ACTIVE_PROVIDER_FILTER);
 *  - the cabin has at least `seats` seats available (total - booked - held, ADR-0002).
 * FLT-15 then keeps rows whose fare per passenger is within [minPriceMinor, maxPriceMinor] (inclusive) and sorts
 * by departure (default), price or duration, all other criteria unchanged.
 * Only seeded airports are accepted (FLT-02). An empty page is the "no flights found" result.
 */
@Injectable()
export class FlightSearchService implements FlightsSearch {
  constructor(
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @Inject(REFERENCE_SERVICE) private readonly reference: ReferenceService,
  ) {}

  /**
   * FLIGHTS_SEARCH contract: one-way search with passenger types and the cabin filter (FLT-12).
   * Round trips are two searches; the contract refuses `returnDate` rather than silently ignore it.
   */
  async search(query: FlightSearchQuery): Promise<Page<FlightSearchResult>> {
    if (query.returnDate !== undefined) {
      throw new ValidationFailedException([
        {
          field: 'returnDate',
          message:
            'FLIGHTS_SEARCH.search is one way: search the return leg separately (or use GET /api/flights/search/round-trip)',
        },
      ]);
    }
    const page = await this.searchOneWay({
      from: query.from,
      to: query.to,
      departureDate: query.departureDate,
      party: {
        adults: query.adults,
        children: query.children,
        infants: query.infants,
      },
      cabinClass: query.cabinClass,
      page: query.page,
      minPriceMinor: query.minPriceMinor,
      maxPriceMinor: query.maxPriceMinor,
      sort: query.sort,
    });
    return {
      ...page,
      items: page.items.map((r) => ({
        flightId: r.flightId,
        airlineId: r.airlineId,
        flightNumber: r.flightNumber,
        from: r.from,
        to: r.to,
        departureUtc: r.departureUtc,
        arrivalUtc: r.arrivalUtc,
        durationMinutes: r.durationMinutes,
        cabinClass: r.cabinClass,
        seatsLeft: r.seatsLeft,
        totalPriceMinor: r.totalPriceMinor,
      })),
    };
  }

  /**
   * FLT-11/FLT-12/FLT-15: one page of one-way results. Validates everything first so all errors come
   * back together (GEN-02), then runs the aggregation (10 per page, GEN-05).
   */
  async searchOneWay(
    criteria: SearchCriteria,
    now: Date = new Date(),
  ): Promise<Page<FlightSearchResultDto>> {
    const from = criteria.from.trim().toUpperCase();
    const to = criteria.to.trim().toUpperCase();
    const [origin, destination] = await Promise.all([
      this.reference.getAirport(from),
      this.reference.getAirport(to),
    ]);
    const errors = [
      ...airportErrors(from, to, origin, destination),
      ...criteriaErrors(criteria),
    ];
    const day = localDay(criteria.departureDate, origin, errors);
    if (errors.length || !origin || !destination || !day) {
      throw new ValidationFailedException(errors);
    }
    const { party } = criteria;
    const pipeline = buildSearchPipeline({
      from,
      to,
      day,
      now,
      seats: party.adults + (party.children ?? 0),
      cabinClass: criteria.cabinClass,
      minPriceMinor: criteria.minPriceMinor,
      maxPriceMinor: criteria.maxPriceMinor,
      sort: criteria.sort,
      page: criteria.page,
    });
    const [result] = await this.flights
      .aggregate<{ items: SearchRow[]; total: { n: number }[] }>(pipeline)
      .exec();
    const total = result?.total[0]?.n ?? 0;
    const items = (result?.items ?? []).map((row) =>
      toResult(row, origin, destination, party),
    );
    return toPage(items, total, criteria.page);
  }

  /**
   * FLT-12 a: outbound and return options in one response, for the same party and filters. The return
   * leg searches the reverse route on returnDate (local date at the outbound arrival airport); each list
   * is paginated on its own (page, returnPage; GEN-05).
   *
   * Both legs are validated together, so every error comes back at once (GEN-02): the return leg's date
   * errors are reported on returnDate, and its other errors repeat the outbound ones, so they are
   * dropped. The two dates are compared only when both are real calendar dates.
   */
  async searchRoundTrip(
    criteria: SearchCriteria & { returnDate: string; returnPage: number },
    now: Date = new Date(),
  ): Promise<{
    outbound: Page<FlightSearchResultDto>;
    return: Page<FlightSearchResultDto>;
  }> {
    const back: SearchCriteria = {
      ...criteria,
      from: criteria.to,
      to: criteria.from,
      departureDate: criteria.returnDate,
      page: criteria.returnPage,
    };
    const [outbound, inbound] = await Promise.allSettled([
      this.searchOneWay(criteria, now),
      this.searchOneWay(back, now),
    ]);
    const errors: FieldError[] = [
      ...fieldErrorsOf(outbound),
      ...fieldErrorsOf(inbound)
        .filter((f) => f.field === 'departureDate')
        .map((f) => ({ ...f, field: 'returnDate' })),
    ];
    const datesValid = !errors.some(
      (f) => f.field === 'departureDate' || f.field === 'returnDate',
    );
    if (datesValid && criteria.returnDate < criteria.departureDate) {
      errors.push({
        field: 'returnDate',
        message: `returnDate (${criteria.returnDate}) must be on or after departureDate (${criteria.departureDate})`,
      });
    }
    if (errors.length) throw new ValidationFailedException(errors);
    if (outbound.status === 'rejected') throw outbound.reason;
    if (inbound.status === 'rejected') throw inbound.reason;
    return { outbound: outbound.value, return: inbound.value };
  }
}

/** FLT-02/FLT-11: both airports seeded and different. */
function airportErrors(
  from: string,
  to: string,
  origin: Airport | null | undefined,
  destination: Airport | null | undefined,
): FieldError[] {
  const errors: FieldError[] = [];
  if (!origin)
    errors.push({
      field: 'from',
      message: `Unknown airport "${from}" (see GET /api/airports)`,
    });
  if (!destination)
    errors.push({
      field: 'to',
      message: `Unknown airport "${to}" (see GET /api/airports)`,
    });
  if (from === to)
    errors.push({
      field: 'to',
      message: 'Departure and arrival airports must differ',
    });
  return errors;
}

/**
 * FLT-12 party rules and cabin class, FLT-15 price range (min > max is an error, not an empty
 * result); checked here so contract callers get them too.
 */
function criteriaErrors(criteria: SearchCriteria): FieldError[] {
  const errors: FieldError[] = [...partyErrors(criteria.party)];
  if (
    criteria.cabinClass !== undefined &&
    !CABIN_CLASSES.includes(criteria.cabinClass)
  ) {
    errors.push({
      field: 'cabinClass',
      message: `cabinClass must be one of: ${CABIN_CLASSES.join(', ')}`,
    });
  }
  const { minPriceMinor, maxPriceMinor } = criteria;
  if (
    minPriceMinor !== undefined &&
    maxPriceMinor !== undefined &&
    minPriceMinor > maxPriceMinor
  ) {
    errors.push({
      field: 'maxPriceMinor',
      message: `maxPriceMinor (${maxPriceMinor}) must be greater than or equal to minPriceMinor (${minPriceMinor})`,
    });
  }
  return errors;
}

/**
 * The local calendar day at the departure airport as UTC bounds (GEN-06). With an unknown airport
 * there is no zone, but an impossible date (2028-13-40) is still reported together with the airport
 * error (GEN-02); UTC is enough to tell whether the date exists. Pushes onto `errors`.
 */
function localDay(
  date: string,
  origin: Airport | null | undefined,
  errors: FieldError[],
): { start: Date; end: Date } | null {
  try {
    const range = localDayRangeUtc(date, origin?.timeZone ?? 'UTC');
    return origin ? range : null;
  } catch (e) {
    if (!(e instanceof InvalidInputError)) throw e;
    errors.push({ field: 'departureDate', message: e.message });
    return null;
  }
}

function toResult(
  row: SearchRow,
  origin: Airport,
  destination: Airport,
  party: Party,
): FlightSearchResultDto {
  const price = priceParty(row.cabin.priceMinor, party);
  return {
    flightId: row._id.toHexString(),
    airlineId: row.airlineId.toHexString(),
    airlineName: row.airline.name,
    airlineCode: row.airline.code,
    flightNumber: row.flightNumber,
    from: row.from,
    to: row.to,
    departureUtc: row.departureUtc,
    arrivalUtc: row.arrivalUtc,
    departure: {
      airport: row.from,
      timeZone: origin.timeZone,
      utc: row.departureUtc,
      local: utcToLocalIso(row.departureUtc, origin.timeZone),
    },
    arrival: {
      airport: row.to,
      timeZone: destination.timeZone,
      utc: row.arrivalUtc,
      local: utcToLocalIso(row.arrivalUtc, destination.timeZone),
    },
    durationMinutes: durationMinutes(row.departureUtc, row.arrivalUtc),
    cabinId: row.cabin._id.toHexString(),
    cabinClass: row.cabin.class,
    seatsLeft: row.cabin.seatsAvailable,
    pricePerPassengerMinor: row.cabin.priceMinor,
    infantFareMinor: price.infantFareMinor,
    totalPriceMinor: price.totalMinor,
    freeBags: row.cabin.freeBags,
    maxKgPerBag: row.cabin.maxKgPerBag,
  };
}

/** Field errors of a failed search leg; anything other than a validation failure is rethrown. */
function fieldErrorsOf(outcome: PromiseSettledResult<unknown>): FieldError[] {
  if (outcome.status === 'fulfilled') return [];
  if (outcome.reason instanceof ValidationFailedException) {
    return outcome.reason.fieldErrors ?? [];
  }
  throw outcome.reason;
}
