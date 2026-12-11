import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import { AdminAnalyticsQueryDto } from './dto/admin-analytics.dto';
import {
  AdminAnalyticsService,
  resolvePeriod,
} from './admin-analytics.service';

const NOW = new Date('2028-06-15T10:00:00Z');
const AIRLINE = new Types.ObjectId();
const HOTEL = new Types.ObjectId();

const failing = (query: object) =>
  validateSync(plainToInstance(AdminAnalyticsQueryDto, query)).map(
    (e) => e.property,
  );

describe('AdminAnalyticsQueryDto (BON-01)', () => {
  it('lets every field be left out', () => {
    expect(failing({})).toEqual([]);
  });

  it('normalises the type and rejects unknown ones and bad dates', () => {
    const dto = plainToInstance(AdminAnalyticsQueryDto, { type: ' HOTEL ' });
    expect(dto.type).toBe('hotel');
    expect(failing({ type: 'bus' })).toEqual(['type']);
    expect(failing({ from: '2028-02-30' })).toEqual(['from']);
    expect(failing({ to: 'yesterday' })).toEqual(['to']);
  });
});

/** The field errors of the 400 `resolvePeriod` throws for this query. */
function fieldErrorsOf(query: { from?: string; to?: string }): unknown {
  try {
    resolvePeriod(query, NOW);
  } catch (error) {
    return (error as { getResponse(): { fieldErrors: unknown } }).getResponse()
      .fieldErrors;
  }
  throw new Error('resolvePeriod did not throw');
}

describe('resolvePeriod (BON-01)', () => {
  it('defaults to the last 30 days, today included', () => {
    expect(resolvePeriod({}, NOW)).toEqual({
      from: '2028-05-17',
      to: '2028-06-15',
    });
  });

  it('ends today with only from, and starts 29 days before with only to', () => {
    expect(resolvePeriod({ from: '2028-06-01' }, NOW)).toEqual({
      from: '2028-06-01',
      to: '2028-06-15',
    });
    expect(resolvePeriod({ to: '2028-03-31' }, NOW)).toEqual({
      from: '2028-03-02',
      to: '2028-03-31',
    });
  });

  it('accepts a single day and exactly 366 days', () => {
    expect(
      resolvePeriod({ from: '2028-06-01', to: '2028-06-01' }, NOW),
    ).toEqual({ from: '2028-06-01', to: '2028-06-01' });
    expect(() =>
      resolvePeriod({ from: '2027-12-31', to: '2028-12-30' }, NOW),
    ).not.toThrow();
  });

  it('rejects to before from and more than 366 days', () => {
    expect(fieldErrorsOf({ from: '2028-06-02', to: '2028-06-01' })).toEqual([
      { field: 'to', message: 'to must be on or after from' },
    ]);
    expect(fieldErrorsOf({ from: '2027-12-31', to: '2028-12-31' })).toEqual([
      { field: 'to', message: 'The period may cover at most 366 days' },
    ]);
  });

  it('lets a from in the future make a one-day period (to is today at the earliest)', () => {
    expect(resolvePeriod({ from: '2028-07-01' }, NOW)).toEqual({
      from: '2028-07-01',
      to: '2028-07-01',
    });
  });
});

type Stage = Record<string, Record<string, unknown>>;

function service(
  facets: Record<'FLIGHT' | 'HOTEL', object>,
  airlines: { id: string; name: string }[] = [],
) {
  const pipelines: Stage[][] = [];
  const payments = {
    aggregate: jest.fn((pipeline: Stage[]) => {
      pipelines.push(pipeline);
      const type = pipeline[0].$match.bookingType as 'FLIGHT' | 'HOTEL';
      return { exec: () => Promise.resolve([facets[type]]) };
    }),
  };
  const findMany = jest.fn().mockResolvedValue(airlines);
  const config = { get: () => 'USD' };
  const svc = new AdminAnalyticsService(
    payments as never,
    { findMany } as never,
    config as never,
  );
  return { svc, pipelines, findMany };
}

const sums = (
  counted: number,
  cancelled: number,
  gross: number,
  refunded: number,
) => ({
  counted,
  cancelled,
  gross,
  refunded,
});

describe('AdminAnalyticsService (BON-01)', () => {
  const flightFacet = {
    providers: [
      { _id: AIRLINE, hotelName: null, ...sums(2, 1, 300_000, 100_000) },
    ],
    days: [
      { _id: '2028-06-14', ...sums(1, 1, 200_000, 100_000) },
      { _id: '2028-06-15', ...sums(1, 0, 100_000, 0) },
    ],
  };
  const hotelFacet = {
    providers: [
      { _id: HOTEL, hotelName: 'Nile Hotel', ...sums(1, 0, 450_000, 0) },
    ],
    days: [{ _id: '2028-06-15', ...sums(1, 0, 450_000, 0) }],
  };

  it('merges both types, sorted by net revenue, with totals and a zero-filled series', async () => {
    const { svc, findMany } = service(
      { FLIGHT: flightFacet, HOTEL: hotelFacet },
      [{ id: AIRLINE.toHexString(), name: 'Nile Air' }],
    );
    const out = await svc.get({ from: '2028-06-13', to: '2028-06-15' }, NOW);
    expect(findMany).toHaveBeenCalledWith([AIRLINE.toHexString()]);
    expect(out.period).toEqual({ from: '2028-06-13', to: '2028-06-15' });
    expect(out.type).toBeNull();
    expect(out.providers).toEqual([
      {
        providerId: HOTEL.toHexString(),
        name: 'Nile Hotel',
        type: ProviderType.Hotel,
        currency: 'USD',
        bookingsCount: 1,
        cancelledCount: 0,
        grossRevenueMinor: 450_000,
        refundedMinor: 0,
        netRevenueMinor: 450_000,
      },
      {
        providerId: AIRLINE.toHexString(),
        name: 'Nile Air',
        type: ProviderType.Airline,
        currency: 'USD',
        bookingsCount: 2,
        cancelledCount: 1,
        grossRevenueMinor: 300_000,
        refundedMinor: 100_000,
        netRevenueMinor: 200_000,
      },
    ]);
    expect(out.totals).toEqual({
      bookingsCount: 3,
      cancelledCount: 1,
      grossRevenueMinor: 750_000,
      refundedMinor: 100_000,
      netRevenueMinor: 650_000,
    });
    expect(out.daily).toEqual([
      { date: '2028-06-13', bookings: 0, netRevenueMinor: 0 },
      { date: '2028-06-14', bookings: 1, netRevenueMinor: 100_000 },
      { date: '2028-06-15', bookings: 2, netRevenueMinor: 550_000 },
    ]);
  });

  it('reads only the requested type and matches payments captured in the UTC days', async () => {
    const { svc, pipelines, findMany } = service({
      FLIGHT: { providers: [], days: [] },
      HOTEL: hotelFacet,
    });
    const out = await svc.get(
      { from: '2028-06-14', to: '2028-06-15', type: 'hotel' },
      NOW,
    );
    expect(pipelines).toHaveLength(1);
    expect(pipelines[0][0].$match).toEqual({
      status: 'SUCCEEDED',
      bookingType: 'HOTEL',
      paidAt: {
        $gte: new Date('2028-06-14T00:00:00Z'),
        $lt: new Date('2028-06-16T00:00:00Z'),
      },
    });
    expect(findMany).not.toHaveBeenCalled();
    expect(out.type).toBe('hotel');
    expect(out.providers.map((p) => p.name)).toEqual(['Nile Hotel']);
  });

  it('returns empty lists and a zero series when nothing was captured', async () => {
    const { svc } = service({
      FLIGHT: { providers: [], days: [] },
      HOTEL: { providers: [], days: [] },
    });
    const out = await svc.get({ from: '2028-06-14', to: '2028-06-15' }, NOW);
    expect(out.providers).toEqual([]);
    expect(out.totals.netRevenueMinor).toBe(0);
    expect(out.daily).toHaveLength(2);
  });

  it('names an airline that no longer exists "Unknown airline"', async () => {
    const { svc } = service({
      FLIGHT: flightFacet,
      HOTEL: { providers: [], days: [] },
    });
    const out = await svc.get({ from: '2028-06-14', to: '2028-06-15' }, NOW);
    expect(out.providers[0].name).toBe('Unknown airline');
  });
});
