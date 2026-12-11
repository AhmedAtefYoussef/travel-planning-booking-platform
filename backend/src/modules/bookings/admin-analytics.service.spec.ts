import { Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import { AppException } from '../../common/errors/app.exception';
import { AdminAnalyticsService } from './admin-analytics.service';

const AIRLINE = new Types.ObjectId();
const GONE_AIRLINE = new Types.ObjectId();
const HOTEL = new Types.ObjectId();

const groups = [
  {
    _id: { type: ProviderType.Hotel, id: HOTEL },
    name: 'Nile View',
    bookings: 2,
    cancelled: 0,
    grossMinor: 50_000,
    refundedMinor: 0,
  },
  {
    _id: { type: ProviderType.Airline, id: AIRLINE },
    name: null,
    bookings: 3,
    cancelled: 1,
    grossMinor: 90_000,
    refundedMinor: 15_000,
  },
  {
    _id: { type: ProviderType.Airline, id: GONE_AIRLINE },
    name: null,
    bookings: 1,
    cancelled: 0,
    grossMinor: 10_000,
    refundedMinor: 0,
  },
];

function service(rows: object[] = groups) {
  const pipelines: unknown[][] = [];
  const flights = {
    aggregate: jest.fn((pipeline: unknown[]) => {
      pipelines.push(pipeline);
      return { exec: () => Promise.resolve(rows) };
    }),
  };
  const airlines = {
    findMany: jest.fn((ids: string[]) =>
      Promise.resolve(
        ids
          .filter((id) => id === AIRLINE.toHexString())
          .map((id) => ({ id, name: 'Nile Air', isActive: true })),
      ),
    ),
  };
  const config = { get: jest.fn(() => 'USD') };
  const svc = new AdminAnalyticsService(
    flights as never,
    {} as never,
    airlines as never,
    config as never,
  );
  return { svc, pipelines, airlines };
}

describe('AdminAnalyticsService: BON-01', () => {
  it('BON-01 sums each provider, names airlines, and sorts by net revenue', async () => {
    const { svc } = service();
    const res = await svc.summary({ from: '2028-01-01', to: '2028-01-31' });
    expect(res).toEqual({
      from: '2028-01-01',
      to: '2028-01-31',
      currency: 'USD',
      totals: {
        bookings: 6,
        cancelled: 1,
        grossMinor: 150_000,
        refundedMinor: 15_000,
        netMinor: 135_000,
      },
      providers: [
        {
          type: ProviderType.Airline,
          id: AIRLINE.toHexString(),
          name: 'Nile Air',
          bookings: 3,
          cancelled: 1,
          grossMinor: 90_000,
          refundedMinor: 15_000,
          netMinor: 75_000,
        },
        expect.objectContaining({ name: 'Nile View', netMinor: 50_000 }),
        expect.objectContaining({ name: 'Unknown airline', netMinor: 10_000 }),
      ],
    });
  });

  it('BON-01 counts the period by payment date, inclusive of the last day', async () => {
    const { svc, pipelines } = service([]);
    await svc.summary({ from: '2028-02-01', to: '2028-02-29' });
    expect(pipelines[0][0]).toEqual({
      $match: {
        confirmedAt: {
          $gte: new Date('2028-02-01T00:00:00.000Z'),
          $lt: new Date('2028-03-01T00:00:00.000Z'),
        },
      },
    });
  });

  it('BON-01 returns zero totals and does not look up airlines when nothing was paid', async () => {
    const { svc, airlines } = service([]);
    const res = await svc.summary({ from: '2028-01-01', to: '2028-01-01' });
    expect(res.providers).toEqual([]);
    expect(res.totals).toEqual({
      bookings: 0,
      cancelled: 0,
      grossMinor: 0,
      refundedMinor: 0,
      netMinor: 0,
    });
    expect(airlines.findMany).not.toHaveBeenCalled();
  });

  it('BON-01 rejects a backwards period and one longer than 366 days', async () => {
    const { svc, pipelines } = service();
    await expect(
      svc.summary({ from: '2028-02-01', to: '2028-01-31' }),
    ).rejects.toBeInstanceOf(AppException);
    await expect(
      svc.summary({ from: '2028-01-01', to: '2029-01-01' }),
    ).rejects.toBeInstanceOf(AppException);
    // 2028 is a leap year: 1 Jan to 31 Dec is exactly 366 days.
    await expect(
      svc.summary({ from: '2028-01-01', to: '2028-12-31' }),
    ).resolves.toBeDefined();
    expect(pipelines).toHaveLength(1);
  });
});
