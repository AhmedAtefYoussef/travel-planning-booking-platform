import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { BookingStatus } from '../src/common/contracts';
import { FlightBooking, HotelReservation } from '../src/modules/bookings';
import { Payment, PaymentStatus, Refund } from '../src/modules/payments';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';
import { TEST_ENV } from './support/test-env';

/**
 * BON-01, ACC-11: the admin's bookings and revenue per provider. Other suites share the database, so
 * every payment of this suite is captured in March 2033 (used by no other suite) and every assertion
 * narrows to that month. Documents are inserted directly: only the aggregation is under test.
 */
describe('Admin analytics (e2e): BON-01', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  let admin: LoggedIn;
  let traveller: LoggedIn;
  let airlineId: string;
  const hotelId = new Types.ObjectId();
  const MARCH = 'from=2033-03-01&to=2033-03-31';

  const analytics = (who: LoggedIn | null, query = '') => {
    const req = http().get(`/api/admin/analytics${query ? `?${query}` : ''}`);
    if (who) req.set('Cookie', who.cookie);
    return req;
  };

  let seq = 0;
  async function capture(opts: {
    kind: 'flight' | 'hotel';
    status: BookingStatus;
    paidAt: string;
    amountMinor: number;
    refundMinor?: number;
    refundStatus?: string;
  }) {
    const userId = new Types.ObjectId(traveller.userId);
    const bookingId = new Types.ObjectId();
    const paymentId = new Types.ObjectId();
    const base = { _id: bookingId, userId, status: opts.status };
    if (opts.kind === 'flight') {
      await app
        .get<Model<FlightBooking>>(getModelToken(FlightBooking.name))
        .collection.insertOne({
          ...base,
          segments: [{ airlineId: new Types.ObjectId(airlineId) }],
        });
    } else {
      await app
        .get<Model<HotelReservation>>(getModelToken(HotelReservation.name))
        .collection.insertOne({
          ...base,
          hotelId,
          hotelName: 'Analytics Hotel',
        });
    }
    await app
      .get<Model<Payment>>(getModelToken(Payment.name))
      .collection.insertOne({
        _id: paymentId,
        bookingType: opts.kind.toUpperCase(),
        bookingId,
        userId,
        stripePaymentIntentId: `pi_analytics_${++seq}_${Date.now()}`,
        amountMinor: opts.amountMinor,
        currency: TEST_ENV.PLATFORM_CURRENCY,
        status: PaymentStatus.Succeeded,
        paidAt: new Date(opts.paidAt),
      });
    if (opts.refundMinor) {
      await app
        .get<Model<Refund>>(getModelToken(Refund.name))
        .collection.insertOne({
          paymentId,
          bookingType: opts.kind.toUpperCase(),
          bookingId,
          userId,
          amountMinor: opts.refundMinor,
          currency: TEST_ENV.PLATFORM_CURRENCY,
          status: opts.refundStatus ?? 'REFUNDED',
        });
    }
  }

  beforeAll(async () => {
    app = await createTestApp();
    admin = await loginAs(app, Role.Admin);
    traveller = await loginAs(app, Role.User);
    airlineId = (
      await http()
        .post('/api/airlines')
        .set('x-dev-user', 'ADMIN')
        .send({ name: 'Analytics Air', code: 'XQ' })
        .expect(201)
    ).body.id as string;

    // Flights: two kept (one on the last second of 1 March), one cancelled with a full refund.
    await capture({
      kind: 'flight',
      status: BookingStatus.Confirmed,
      paidAt: '2033-03-01T23:59:59Z',
      amountMinor: 100_000,
    });
    await capture({
      kind: 'flight',
      status: BookingStatus.Completed,
      paidAt: '2033-03-03T09:00:00Z',
      amountMinor: 50_000,
    });
    await capture({
      kind: 'flight',
      status: BookingStatus.Cancelled,
      paidAt: '2033-03-03T10:00:00Z',
      amountMinor: 70_000,
      refundMinor: 70_000,
    });
    // A failed refund does not reduce revenue.
    await capture({
      kind: 'flight',
      status: BookingStatus.Confirmed,
      paidAt: '2033-03-04T10:00:00Z',
      amountMinor: 20_000,
      refundMinor: 5_000,
      refundStatus: 'FAILED',
    });
    // Captured outside the month: before it, and the first instant after it.
    await capture({
      kind: 'flight',
      status: BookingStatus.Confirmed,
      paidAt: '2033-02-28T23:59:59Z',
      amountMinor: 999_000,
    });
    await capture({
      kind: 'flight',
      status: BookingStatus.Confirmed,
      paidAt: '2033-04-01T00:00:00Z',
      amountMinor: 999_000,
    });
    // Hotel: one kept, one partly refunded (cancelled).
    await capture({
      kind: 'hotel',
      status: BookingStatus.Confirmed,
      paidAt: '2033-03-03T12:00:00Z',
      amountMinor: 300_000,
    });
    await capture({
      kind: 'hotel',
      status: BookingStatus.Cancelled,
      paidAt: '2033-03-10T12:00:00Z',
      amountMinor: 200_000,
      refundMinor: 80_000,
      refundStatus: 'PENDING',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports bookings and net revenue per provider, totals and a daily series for the period', async () => {
    const res = await analytics(admin, MARCH).expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body.period).toEqual({ from: '2033-03-01', to: '2033-03-31' });
    expect(res.body.currency).toBe(TEST_ENV.PLATFORM_CURRENCY);
    expect(res.body.providers).toEqual([
      {
        providerId: hotelId.toHexString(),
        name: 'Analytics Hotel',
        type: 'HOTEL',
        currency: TEST_ENV.PLATFORM_CURRENCY,
        bookingsCount: 1,
        cancelledCount: 1,
        grossRevenueMinor: 500_000,
        refundedMinor: 80_000,
        netRevenueMinor: 420_000,
      },
      {
        providerId: airlineId,
        name: 'Analytics Air',
        type: 'AIRLINE',
        currency: TEST_ENV.PLATFORM_CURRENCY,
        bookingsCount: 3,
        cancelledCount: 1,
        grossRevenueMinor: 240_000,
        refundedMinor: 70_000,
        netRevenueMinor: 170_000,
      },
    ]);
    expect(res.body.totals).toEqual({
      bookingsCount: 4,
      cancelledCount: 2,
      grossRevenueMinor: 740_000,
      refundedMinor: 150_000,
      netRevenueMinor: 590_000,
    });
    const daily = res.body.daily as {
      date: string;
      bookings: number;
      netRevenueMinor: number;
    }[];
    expect(daily).toHaveLength(31);
    expect(daily[0]).toEqual({
      date: '2033-03-01',
      bookings: 1,
      netRevenueMinor: 100_000,
    });
    expect(daily[1]).toEqual({
      date: '2033-03-02',
      bookings: 0,
      netRevenueMinor: 0,
    });
    // 3 March: flights 50 000 + 0 (cancelled, fully refunded), hotel 300 000.
    expect(daily[2]).toEqual({
      date: '2033-03-03',
      bookings: 2,
      netRevenueMinor: 350_000,
    });
  });

  it('filters by provider type', async () => {
    const airlines = await analytics(admin, `${MARCH}&type=airline`).expect(
      200,
    );
    expect(
      airlines.body.providers.map((p: { type: string }) => p.type),
    ).toEqual(['AIRLINE']);
    expect(airlines.body.totals.netRevenueMinor).toBe(170_000);
    const hotels = await analytics(admin, `${MARCH}&type=hotel`).expect(200);
    expect(hotels.body.type).toBe('hotel');
    expect(hotels.body.totals.netRevenueMinor).toBe(420_000);
  });

  it('is empty, not an error, for a period without payments', async () => {
    const res = await analytics(admin, 'from=2033-05-01&to=2033-05-03').expect(
      200,
    );
    expect(res.body.providers).toEqual([]);
    expect(res.body.totals.netRevenueMinor).toBe(0);
    expect(res.body.daily).toHaveLength(3);
  });

  it('defaults to the last 30 days', async () => {
    const res = await analytics(admin).expect(200);
    expect(res.body.daily).toHaveLength(30);
    expect(res.body.period.to).toBe(new Date().toISOString().slice(0, 10));
  });

  it.each([
    ['to before from', 'from=2033-03-10&to=2033-03-09'],
    ['more than 366 days', 'from=2032-01-01&to=2033-03-01'],
    ['an impossible date', 'from=2033-02-30'],
    ['an unknown type', `${MARCH}&type=bus`],
    ['an unknown parameter', `${MARCH}&provider=x`],
  ])('answers 400 for %s', async (_name, query) => {
    const res = await analytics(admin, query).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('is for admins only: 401 without a session, 403 for a user', async () => {
    await analytics(null, MARCH).expect(401);
    await analytics(traveller, MARCH).expect(403);
  });
});
