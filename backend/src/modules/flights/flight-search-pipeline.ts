import type { PipelineStage, Types } from 'mongoose';
import {
  ACTIVE_PROVIDER_FILTER,
  type CabinClass,
} from '../../common/contracts';
import { PAGE_SIZE, skipFor } from '../../common/pagination/pagination';
import type { FlightSort } from './dto/flight-search.dto';
import { AIRLINES_COLLECTION } from './schemas/airline.schema';
import { FlightStatus } from './schemas/flight.schema';

/**
 * The aggregation behind the one-way flight search (FLT-11, FLT-12, FLT-15, GEN-05): one row per
 * flight and cabin. Pure (no database access), so each stage is unit-testable.
 */

/**
 * FLT-15 sorts, all ascending. "price" is the fare per passenger (the same order as the total, since
 * every row is for the same party). Ties are broken by departure, then fare, then ids, so pages
 * never overlap or skip rows.
 */
const SORT_STAGES: Record<FlightSort, Record<string, 1>> = {
  departure: {
    departureUtc: 1,
    'cabin.priceMinor': 1,
    _id: 1,
    'cabin._id': 1,
  },
  price: { 'cabin.priceMinor': 1, departureUtc: 1, _id: 1, 'cabin._id': 1 },
  duration: {
    durationMs: 1,
    departureUtc: 1,
    'cabin.priceMinor': 1,
    _id: 1,
    'cabin._id': 1,
  },
};

export interface SearchRow {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
  flightNumber: string;
  from: string;
  to: string;
  departureUtc: Date;
  arrivalUtc: Date;
  airline: { name: string; code: string };
  cabin: {
    _id: Types.ObjectId;
    class: CabinClass;
    seatsAvailable: number;
    priceMinor: number;
    freeBags: number;
    maxKgPerBag: number;
  };
  durationMs: number;
}

/** Everything the pipeline filters on; already validated by the service. */
export interface SearchPipelineParams {
  from: string;
  to: string;
  /** Local day at the departure airport as UTC bounds (GEN-06). */
  day: { start: Date; end: Date };
  now: Date;
  /** Seats needed: adults + children; infants sit on a lap (FLT-12). */
  seats: number;
  cabinClass?: CabinClass;
  minPriceMinor?: number;
  maxPriceMinor?: number;
  sort?: FlightSort;
  page: number;
}

/** ACTIVE_PROVIDER_FILTER keys prefixed for the joined `airline` document (ACC-15). */
function activeAirlineMatch(): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(ACTIVE_PROVIDER_FILTER).map(([k, v]) => [`airline.${k}`, v]),
  );
}

/**
 * FLT-15 inclusive price range on the fare per passenger (decided in PR #17: it is the price users
 * compare and the one shown next to each result); no stage when neither bound is given.
 */
export function priceRangeStage(
  min: number | undefined,
  max: number | undefined,
): PipelineStage[] {
  if (min === undefined && max === undefined) return [];
  const range: { $gte?: number; $lte?: number } = {};
  if (min !== undefined) range.$gte = min;
  if (max !== undefined) range.$lte = max;
  return [{ $match: { 'cabins.priceMinor': range } }];
}

/** The cabin-level match: enough free seats (infants take none) and the optional class (FLT-12). */
function cabinMatch(p: SearchPipelineParams): PipelineStage {
  return {
    $match: {
      'cabins.seatsAvailable': { $gte: p.seats },
      ...(p.cabinClass ? { 'cabins.class': p.cabinClass } : {}),
    },
  };
}

/** The full pipeline: filter, join the airline, one row per cabin, sort, page (10 per page). */
export function buildSearchPipeline(p: SearchPipelineParams): PipelineStage[] {
  return [
    {
      $match: {
        from: p.from,
        to: p.to,
        status: FlightStatus.Scheduled,
        // The local day includes its first instant (a 00:00 departure) but not the next midnight;
        // flights later today are still searchable, ones that already left are not.
        departureUtc: { $gte: p.day.start, $lt: p.day.end, $gt: p.now },
      },
    },
    {
      $lookup: {
        // The airlines collection (airline.schema.ts); joined to apply the active-provider filter.
        from: AIRLINES_COLLECTION,
        localField: 'airlineId',
        foreignField: '_id',
        as: 'airline',
      },
    },
    { $unwind: '$airline' },
    { $match: activeAirlineMatch() },
    { $unwind: '$cabins' },
    cabinMatch(p),
    {
      $addFields: {
        durationMs: { $subtract: ['$arrivalUtc', '$departureUtc'] },
      },
    },
    ...priceRangeStage(p.minPriceMinor, p.maxPriceMinor),
    {
      $project: {
        airlineId: 1,
        flightNumber: 1,
        from: 1,
        to: 1,
        departureUtc: 1,
        arrivalUtc: 1,
        airline: { name: '$airline.name', code: '$airline.code' },
        cabin: '$cabins',
        durationMs: 1,
      },
    },
    { $sort: SORT_STAGES[p.sort ?? 'departure'] },
    {
      $facet: {
        items: [{ $skip: skipFor(p.page) }, { $limit: PAGE_SIZE }],
        total: [{ $count: 'n' }],
      },
    },
  ];
}
