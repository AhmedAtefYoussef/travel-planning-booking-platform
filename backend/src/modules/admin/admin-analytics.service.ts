import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type PipelineStage, Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import {
  AIRLINE_STATUS,
  BookingStatus,
  BookingType,
  RefundStatus,
  type ProviderStatus,
} from '../../common/contracts';
import { ValidationFailedException } from '../../common/errors/app.exception';
import { addDays, parseIsoDate } from '../../common/utils/dates';
import type { EnvironmentVariables } from '../../config/env.validation';
import {
  FLIGHT_BOOKINGS_COLLECTION,
  HOTEL_RESERVATIONS_COLLECTION,
} from '../bookings';
import { Payment, PaymentStatus } from '../payments';
import {
  ANALYTICS_DEFAULT_DAYS,
  ANALYTICS_MAX_DAYS,
  type AdminAnalyticsDto,
  type AdminAnalyticsQueryDto,
  type AnalyticsTotalsDto,
  type DailyAnalyticsDto,
  type ProviderAnalyticsDto,
} from './dto/admin-analytics.dto';

/** What both facets accumulate; `counted` is the confirmed and completed bookings. */
interface Sums {
  counted: number;
  cancelled: number;
  gross: number;
  refunded: number;
}
interface ProviderGroup extends Sums {
  _id: Types.ObjectId;
  hotelName: string | null;
}
interface DayGroup extends Sums {
  _id: string;
}
interface Facet {
  providers: ProviderGroup[];
  days: DayGroup[];
}

const COUNTED = [BookingStatus.Confirmed, BookingStatus.Completed];

const sumsOf = (): Record<string, unknown> => ({
  counted: { $sum: { $cond: [{ $in: ['$status', COUNTED] }, 1, 0] } },
  cancelled: {
    $sum: { $cond: [{ $eq: ['$status', BookingStatus.Cancelled] }, 1, 0] },
  },
  gross: { $sum: '$amountMinor' },
  refunded: { $sum: '$refundedMinor' },
});

/**
 * BON-01: the admin's bookings and revenue per provider. It reads the payments (the captured ones in
 * the period, by `paidAt`), their refunds and their bookings in one aggregation per booking type, and
 * only reads: nothing here writes. It lives in the admin module like ACC-15's provider list and
 * reads the other modules' models through what their public index.ts exports. The period is on the
 * capture date so every figure is explained by one rule: money received in the period, less what was
 * given back for those same payments.
 */
@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @Inject(AIRLINE_STATUS) private readonly airlines: ProviderStatus,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async get(
    query: AdminAnalyticsQueryDto,
    now: Date = new Date(),
  ): Promise<AdminAnalyticsDto> {
    const { from, to } = resolvePeriod(query, now);
    const types = [
      ...(query.type !== 'hotel' ? [BookingType.Flight] : []),
      ...(query.type !== 'airline' ? [BookingType.Hotel] : []),
    ];
    const facets = await Promise.all(
      types.map(async (t) => [t, await this.facetFor(t, from, to)] as const),
    );
    const currency = this.config.get('PLATFORM_CURRENCY', { infer: true });
    const airlineIds = facets
      .filter(([t]) => t === BookingType.Flight)
      .flatMap(([, f]) => f.providers.map((p) => p._id.toHexString()));
    const airlineNames = new Map(
      airlineIds.length === 0
        ? []
        : (await this.airlines.findMany(airlineIds)).map(
            (a) => [a.id, a.name] as const,
          ),
    );

    const providers: ProviderAnalyticsDto[] = facets
      .flatMap(([t, f]) =>
        f.providers.map((p): ProviderAnalyticsDto => {
          const id = p._id.toHexString();
          const flight = t === BookingType.Flight;
          return {
            providerId: id,
            name: flight
              ? (airlineNames.get(id) ?? 'Unknown airline')
              : (p.hotelName ?? 'Unknown hotel'),
            type: flight ? ProviderType.Airline : ProviderType.Hotel,
            currency,
            ...totalsOf(p),
          };
        }),
      )
      .sort(
        (a, b) =>
          b.netRevenueMinor - a.netRevenueMinor ||
          a.name.localeCompare(b.name) ||
          a.providerId.localeCompare(b.providerId),
      );

    return {
      period: { from, to },
      type: query.type ?? null,
      currency,
      totals: totalsOf({
        counted: sum(providers, 'bookingsCount'),
        cancelled: sum(providers, 'cancelledCount'),
        gross: sum(providers, 'grossRevenueMinor'),
        refunded: sum(providers, 'refundedMinor'),
      }),
      providers,
      daily: dailySeries(
        from,
        to,
        facets.flatMap(([, f]) => f.days),
      ),
    };
  }

  /** Providers and days of the payments captured in [from, to] for one booking type. */
  private async facetFor(
    type: BookingType,
    from: string,
    to: string,
  ): Promise<Facet> {
    const flight = type === BookingType.Flight;
    const pipeline: PipelineStage[] = [
      {
        $match: {
          status: PaymentStatus.Succeeded,
          bookingType: type,
          paidAt: {
            $gte: new Date(`${from}T00:00:00Z`),
            $lt: new Date(`${addDays(to, 1)}T00:00:00Z`),
          },
        },
      },
      {
        $lookup: {
          from: 'refunds',
          let: { paymentId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$paymentId', '$$paymentId'] },
                status: { $in: [RefundStatus.Pending, RefundStatus.Refunded] },
              },
            },
            { $group: { _id: null, amountMinor: { $sum: '$amountMinor' } } },
          ],
          as: 'refund',
        },
      },
      {
        $lookup: {
          from: flight
            ? FLIGHT_BOOKINGS_COLLECTION
            : HOTEL_RESERVATIONS_COLLECTION,
          localField: 'bookingId',
          foreignField: '_id',
          pipeline: [
            {
              $project: {
                status: 1,
                providerId: flight
                  ? { $arrayElemAt: ['$segments.airlineId', 0] }
                  : '$hotelId',
                hotelName: flight ? { $literal: null } : '$hotelName',
              },
            },
          ],
          as: 'booking',
        },
      },
      { $unwind: '$booking' },
      {
        $project: {
          paidAt: 1,
          amountMinor: 1,
          refundedMinor: { $ifNull: [{ $first: '$refund.amountMinor' }, 0] },
          status: '$booking.status',
          providerId: '$booking.providerId',
          hotelName: '$booking.hotelName',
        },
      },
      {
        $facet: {
          providers: [
            {
              $group: {
                _id: '$providerId',
                hotelName: { $first: '$hotelName' },
                ...sumsOf(),
              },
            },
          ],
          days: [
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: '$paidAt',
                    timezone: 'UTC',
                  },
                },
                ...sumsOf(),
              },
            },
          ],
        },
      },
    ];
    const [result] = await this.payments.aggregate<Facet>(pipeline).exec();
    return result ?? { providers: [], days: [] };
  }
}

/** The inclusive UTC period of a request: the defaults, then the 400 rules. */
export function resolvePeriod(
  query: Pick<AdminAnalyticsQueryDto, 'from' | 'to'>,
  now: Date,
): { from: string; to: string } {
  const today = now.toISOString().slice(0, 10);
  const to =
    query.to ?? (query.from && query.from > today ? query.from : today);
  const from = query.from ?? addDays(to, -(ANALYTICS_DEFAULT_DAYS - 1));
  if (to < from) {
    throw new ValidationFailedException([
      { field: 'to', message: 'to must be on or after from' },
    ]);
  }
  const days = parseIsoDate(to).diff(parseIsoDate(from), 'days').days + 1;
  if (days > ANALYTICS_MAX_DAYS) {
    throw new ValidationFailedException([
      {
        field: 'to',
        message: `The period may cover at most ${ANALYTICS_MAX_DAYS} days`,
      },
    ]);
  }
  return { from, to };
}

function totalsOf(s: Sums): AnalyticsTotalsDto {
  return {
    bookingsCount: s.counted,
    cancelledCount: s.cancelled,
    grossRevenueMinor: s.gross,
    refundedMinor: s.refunded,
    netRevenueMinor: s.gross - s.refunded,
  };
}

function sum(
  rows: AnalyticsTotalsDto[],
  key: keyof AnalyticsTotalsDto,
): number {
  return rows.reduce((total, r) => total + r[key], 0);
}

/** One entry per day from `from` to `to`, days without a payment as zeros; both types merged by day. */
function dailySeries(
  from: string,
  to: string,
  groups: readonly DayGroup[],
): DailyAnalyticsDto[] {
  const byDay = new Map<string, DailyAnalyticsDto>();
  for (const g of groups) {
    const day = byDay.get(g._id) ?? {
      date: g._id,
      bookings: 0,
      netRevenueMinor: 0,
    };
    day.bookings += g.counted;
    day.netRevenueMinor += g.gross - g.refunded;
    byDay.set(g._id, day);
  }
  const series: DailyAnalyticsDto[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    series.push(byDay.get(d) ?? { date: d, bookings: 0, netRevenueMinor: 0 });
  }
  return series;
}
