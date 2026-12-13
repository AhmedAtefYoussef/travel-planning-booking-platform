/**
 * Admin bookings listing (ACC-17): a read-only, paged view over flight bookings and hotel
 * reservations together. Requirement: ACC-17 (with GEN-05 paging, GEN-06 local time zones).
 */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type PipelineStage, Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import {
  AIRLINE_STATUS,
  BookingStatus,
  BookingType,
  REFERENCE_SERVICE,
  type ProviderStatus,
  type ReferenceService,
} from '../../common/contracts';
import { ValidationFailedException } from '../../common/errors/app.exception';
import {
  PAGE_SIZE,
  skipFor,
  toPage,
  type Page,
} from '../../common/pagination/pagination';
import { addDays } from '../../common/utils/dates';
import { UsersService } from '../users';
import type {
  AdminBookingDto,
  AdminBookingsQueryDto,
} from './dto/admin-bookings.dto';
import { airportZones } from './flight-local-times';
import { FlightBooking } from './schemas/flight-booking.schema';
import {
  HOTEL_RESERVATIONS_COLLECTION,
  HotelReservation,
} from './schemas/hotel-reservation.schema';

/** One row of either collection, projected to the shape both share. */
interface BookingRow {
  _id: Types.ObjectId;
  type: BookingType;
  reference: string | null;
  status: BookingStatus;
  userId: Types.ObjectId;
  providerId: Types.ObjectId;
  hotelName: string | null;
  segments: { flightNumber: string; from: string; to: string }[] | null;
  roomNumbers: string[] | null;
  startsAt: Date;
  endsAt: Date;
  checkIn: string | null;
  checkOut: string | null;
  totalMinor: number;
  currency: string;
  createdAt: Date;
}

const FLIGHT_ROW: Record<string, unknown> = {
  type: { $literal: BookingType.Flight },
  reference: 1,
  status: 1,
  userId: 1,
  providerId: { $arrayElemAt: ['$segments.airlineId', 0] },
  hotelName: { $literal: null },
  segments: {
    $map: {
      input: '$segments',
      as: 's',
      in: { flightNumber: '$$s.flightNumber', from: '$$s.from', to: '$$s.to' },
    },
  },
  roomNumbers: { $literal: null },
  startsAt: 1,
  endsAt: 1,
  checkIn: { $literal: null },
  checkOut: { $literal: null },
  totalMinor: 1,
  currency: 1,
  createdAt: 1,
};

const HOTEL_ROW: Record<string, unknown> = {
  type: { $literal: BookingType.Hotel },
  reference: 1,
  status: 1,
  userId: 1,
  providerId: '$hotelId',
  hotelName: 1,
  segments: { $literal: null },
  roomNumbers: '$rooms.roomNumber',
  startsAt: 1,
  endsAt: 1,
  checkIn: 1,
  checkOut: 1,
  totalMinor: 1,
  currency: 1,
  createdAt: 1,
};

const DELETED_USER = 'Deleted user';

/**
 * ACC-17: the admin's read-only list of every flight booking and hotel reservation, newest first, 10
 * per page (GEN-05), filterable by type, status and a travel-date range. Both collections are read in
 * one aggregation ($unionWith), so sorting and paging are exact across them. Nothing here writes.
 */
@Injectable()
export class AdminBookingsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flights: Model<FlightBooking>,
    @InjectModel(HotelReservation.name)
    private readonly hotels: Model<HotelReservation>,
    @Inject(AIRLINE_STATUS) private readonly airlines: ProviderStatus,
    private readonly users: UsersService,
    @Inject(REFERENCE_SERVICE) private readonly reference: ReferenceService,
  ) {}

  private readonly logger = new Logger(AdminBookingsService.name);

  /** ACC-17: one page of bookings of both kinds, newest first (GEN-05); rejects a `to` earlier than `from`. */
  async list(query: AdminBookingsQueryDto): Promise<Page<AdminBookingDto>> {
    if (query.from && query.to && query.to < query.from) {
      throw new ValidationFailedException([
        { field: 'to', message: 'to must be on or after from' },
      ]);
    }
    const pipeline = pipelineFor(query);
    // Hotel reservations only: run on hotel_reservations; otherwise start from flight_bookings.
    const [result] =
      query.type === BookingType.Hotel
        ? await this.hotels.aggregate<Facet>(pipeline).exec()
        : await this.flights.aggregate<Facet>(pipeline).exec();
    const rows = result?.items ?? [];
    const [users, airlines, zones] = await Promise.all([
      this.usersOf(rows),
      this.airlinesOf(rows),
      airportZones(this.reference, endpointCodes(rows), this.logger),
    ]);
    return toPage(
      rows.map((r) => toDto(r, users, airlines, zones)),
      result?.total[0]?.n ?? 0,
      query.page,
    );
  }

  /** Account id -> name and email for the accounts on the page, in one query. */
  private async usersOf(
    rows: BookingRow[],
  ): Promise<Map<string, { name: string; email: string }>> {
    const ids = [...new Set(rows.map((r) => r.userId.toHexString()))];
    const profiles = await this.users.findProfiles(ids);
    return new Map(
      profiles.map((p) => [p.id, { name: p.name, email: p.email }]),
    );
  }

  /** Airline id -> name for the flight rows (hotel names are stored on the reservation). */
  private async airlinesOf(rows: BookingRow[]): Promise<Map<string, string>> {
    const ids = [
      ...new Set(
        rows
          .filter((r) => r.type === BookingType.Flight)
          .map((r) => r.providerId.toHexString()),
      ),
    ];
    if (ids.length === 0) return new Map();
    const found = new Map(
      (await this.airlines.findMany(ids)).map((a) => [a.id, a.name]),
    );
    return new Map(
      ids.map((id) => [id, found.get(id) ?? 'Unknown airline'] as const),
    );
  }
}

/**
 * The aggregation for one page: each collection's rows are filtered and projected to the shared shape,
 * joined with $unionWith when no type is chosen, then sorted newest first and cut into a page (GEN-05).
 */
function pipelineFor(query: AdminBookingsQueryDto): PipelineStage[] {
  const match = matchFor(query);
  const rowsOf = (shape: Record<string, unknown>): PipelineStage[] => [
    { $match: match },
    { $project: shape },
  ];
  const page: PipelineStage[] = [
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $facet: {
        items: [{ $skip: skipFor(query.page) }, { $limit: PAGE_SIZE }],
        total: [{ $count: 'n' }],
      },
    },
  ];
  const pipeline: PipelineStage[] =
    query.type === undefined
      ? [
          ...rowsOf(FLIGHT_ROW),
          {
            $unionWith: {
              coll: HOTEL_RESERVATIONS_COLLECTION,
              pipeline: rowsOf(HOTEL_ROW),
            },
          } as PipelineStage,
          ...page,
        ]
      : [
          ...rowsOf(query.type === BookingType.Flight ? FLIGHT_ROW : HOTEL_ROW),
          ...page,
        ];
  return pipeline;
}

interface Facet {
  items: BookingRow[];
  total: { n: number }[];
}

/** The filters shared by both collections; dates are UTC calendar days, both ends included. */
function matchFor(query: AdminBookingsQueryDto): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  if (query.status) match.status = query.status;
  if (query.from) match.endsAt = { $gt: new Date(`${query.from}T00:00:00Z`) };
  if (query.to) {
    match.startsAt = { $lt: new Date(`${addDays(query.to, 1)}T00:00:00Z`) };
  }
  return match;
}

/** GEN-06: where a flight booking starts and ends: its first segment's origin and last segment's destination. */
function flightEnds(r: BookingRow): { from: string; to: string } | null {
  const segments = r.segments ?? [];
  const first = segments[0];
  const last = segments[segments.length - 1];
  return first && last ? { from: first.from, to: last.to } : null;
}

/** The airport codes whose time zones the page needs. */
function endpointCodes(rows: readonly BookingRow[]): string[] {
  return rows.flatMap((r) => {
    const ends = r.type === BookingType.Flight ? flightEnds(r) : null;
    return ends ? [ends.from, ends.to] : [];
  });
}

/** The one-line description of what was booked: flight legs, or the reserved room numbers. */
function summaryOf(r: BookingRow): string {
  if (r.type !== BookingType.Flight) {
    return `${r.roomNumbers?.length ?? 0} room(s): ${(r.roomNumbers ?? []).join(', ')}`;
  }
  return (r.segments ?? [])
    .map((s) => `${s.flightNumber} ${s.from} -> ${s.to}`)
    .join(', ');
}

/** The airline or hotel the row belongs to; an airline missing from the directory reads "Unknown airline". */
function providerOf(
  r: BookingRow,
  airlines: ReadonlyMap<string, string>,
): AdminBookingDto['provider'] {
  const id = r.providerId.toHexString();
  if (r.type === BookingType.Flight) {
    return {
      type: ProviderType.Airline,
      id,
      name: airlines.get(id) ?? 'Unknown airline',
    };
  }
  return { type: ProviderType.Hotel, id, name: r.hotelName ?? '' };
}

/** GEN-06: the time zones of a flight's first departure and last arrival airports (absent when unknown). */
function zonesOf(
  r: BookingRow,
  zones: ReadonlyMap<string, string>,
): { startsAtTimeZone?: string; endsAtTimeZone?: string } {
  const ends = r.type === BookingType.Flight ? flightEnds(r) : null;
  const startZone = ends && zones.get(ends.from);
  const endZone = ends && zones.get(ends.to);
  return {
    ...(startZone && { startsAtTimeZone: startZone }),
    ...(endZone && { endsAtTimeZone: endZone }),
  };
}

/** Maps one aggregated row to the admin list item; a deleted account shows as "Deleted user". */
function toDto(
  r: BookingRow,
  users: ReadonlyMap<string, { name: string; email: string }>,
  airlines: ReadonlyMap<string, string>,
  zones: ReadonlyMap<string, string>,
): AdminBookingDto {
  const userId = r.userId.toHexString();
  const user = users.get(userId);
  return {
    id: r._id.toHexString(),
    type: r.type,
    reference: r.reference ?? null,
    status: r.status,
    user: {
      id: userId,
      name: user?.name ?? DELETED_USER,
      email: user?.email ?? null,
    },
    provider: providerOf(r, airlines),
    summary: summaryOf(r),
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    ...zonesOf(r, zones),
    checkIn: r.checkIn ?? null,
    checkOut: r.checkOut ?? null,
    totalMinor: r.totalMinor,
    currency: r.currency,
    createdAt: r.createdAt,
  };
}
