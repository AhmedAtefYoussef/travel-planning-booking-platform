import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type PipelineStage, Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import {
  AIRLINE_STATUS,
  BookingStatus,
  RefundStatus,
  type ProviderStatus,
} from '../../common/contracts';
import { ValidationFailedException } from '../../common/errors/app.exception';
import { addDays } from '../../common/utils/dates';
import type { EnvironmentVariables } from '../../config/env.validation';
import type {
  AdminAnalyticsDto,
  AdminAnalyticsQueryDto,
  ProviderAnalyticsDto,
} from './dto/admin-analytics.dto';
import { FlightBooking } from './schemas/flight-booking.schema';
import {
  HOTEL_RESERVATIONS_COLLECTION,
  HotelReservation,
} from './schemas/hotel-reservation.schema';

/** The payments module's refunds collection, read here through $lookup only (one refund per booking). */
const REFUNDS_COLLECTION = 'refunds';
const MAX_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Group {
  _id: { type: ProviderType; id: Types.ObjectId };
  name: string | null;
  bookings: number;
  cancelled: number;
  grossMinor: number;
  refundedMinor: number;
}

/** One paid booking of either collection: who provided it, what was paid and what was refunded. */
const rowOf = (type: ProviderType, providerId: unknown, name: unknown) => ({
  type: { $literal: type },
  providerId,
  name,
  status: 1,
  totalMinor: 1,
  refundId: 1,
  // FLT-27: the refund of a separately paid fare difference (flights only; missing on hotels).
  extraRefundId: 1,
});

/**
 * BON-01: the admin analytics dashboard. Bookings and revenue per provider (airline of the outbound
 * flight, or hotel) over a period, counted by the day the payment was confirmed. Revenue is what was
 * paid minus what was refunded or is being refunded; failed refunds are ignored. Read-only: both
 * collections are read in one aggregation ($unionWith), and refunds through $lookup.
 */
@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flights: Model<FlightBooking>,
    @InjectModel(HotelReservation.name)
    private readonly hotels: Model<HotelReservation>,
    @Inject(AIRLINE_STATUS) private readonly airlines: ProviderStatus,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async summary(query: AdminAnalyticsQueryDto): Promise<AdminAnalyticsDto> {
    const start = new Date(`${query.from}T00:00:00.000Z`);
    const end = new Date(`${addDays(query.to, 1)}T00:00:00.000Z`);
    if (query.to < query.from) {
      throw new ValidationFailedException([
        { field: 'to', message: 'to must be on or after from' },
      ]);
    }
    if ((end.getTime() - start.getTime()) / DAY_MS > MAX_DAYS) {
      throw new ValidationFailedException([
        { field: 'to', message: `the period can be at most ${MAX_DAYS} days` },
      ]);
    }
    // confirmedAt is set once, when the payment succeeds, and kept on cancellation.
    const paid: PipelineStage = {
      $match: { confirmedAt: { $gte: start, $lt: end } },
    };
    const pipeline: PipelineStage[] = [
      paid,
      {
        $project: rowOf(
          ProviderType.Airline,
          { $arrayElemAt: ['$segments.airlineId', 0] },
          { $literal: null },
        ),
      },
      {
        $unionWith: {
          coll: HOTEL_RESERVATIONS_COLLECTION,
          pipeline: [
            paid,
            { $project: rowOf(ProviderType.Hotel, '$hotelId', '$hotelName') },
          ],
        },
      },
      {
        $lookup: {
          from: REFUNDS_COLLECTION,
          localField: 'refundId',
          foreignField: '_id',
          as: 'refund',
        },
      },
      {
        $lookup: {
          from: REFUNDS_COLLECTION,
          localField: 'extraRefundId',
          foreignField: '_id',
          as: 'extraRefund',
        },
      },
      {
        $group: {
          _id: { type: '$type', id: '$providerId' },
          name: { $first: '$name' },
          bookings: { $sum: 1 },
          cancelled: {
            $sum: {
              $cond: [{ $eq: ['$status', BookingStatus.Cancelled] }, 1, 0],
            },
          },
          grossMinor: { $sum: '$totalMinor' },
          refundedMinor: {
            $sum: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: { $concatArrays: ['$refund', '$extraRefund'] },
                      cond: { $ne: ['$$this.status', RefundStatus.Failed] },
                    },
                  },
                  in: '$$this.amountMinor',
                },
              },
            },
          },
        },
      },
    ];
    const groups = await this.flights.aggregate<Group>(pipeline).exec();
    const airlineNames = await this.airlineNames(groups);
    const providers: ProviderAnalyticsDto[] = groups
      .map((g) => {
        const id = g._id.id.toHexString();
        return {
          type: g._id.type,
          id,
          name:
            g._id.type === ProviderType.Airline
              ? (airlineNames.get(id) ?? 'Unknown airline')
              : (g.name ?? 'Unknown hotel'),
          bookings: g.bookings,
          cancelled: g.cancelled,
          grossMinor: g.grossMinor,
          refundedMinor: g.refundedMinor,
          netMinor: g.grossMinor - g.refundedMinor,
        };
      })
      .sort(
        (a, b) =>
          b.netMinor - a.netMinor ||
          b.bookings - a.bookings ||
          a.name.localeCompare(b.name),
      );
    const sum = (
      key: keyof Omit<ProviderAnalyticsDto, 'type' | 'id' | 'name'>,
    ) => providers.reduce((n, p) => n + p[key], 0);
    return {
      from: query.from,
      to: query.to,
      currency: this.config.get('PLATFORM_CURRENCY', { infer: true }),
      totals: {
        bookings: sum('bookings'),
        cancelled: sum('cancelled'),
        grossMinor: sum('grossMinor'),
        refundedMinor: sum('refundedMinor'),
        netMinor: sum('netMinor'),
      },
      providers,
    };
  }

  private async airlineNames(groups: Group[]): Promise<Map<string, string>> {
    const ids = groups
      .filter((g) => g._id.type === ProviderType.Airline)
      .map((g) => g._id.id.toHexString());
    if (ids.length === 0) return new Map();
    return new Map(
      (await this.airlines.findMany(ids)).map((a) => [a.id, a.name]),
    );
  }
}
