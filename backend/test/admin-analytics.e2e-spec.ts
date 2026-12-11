import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { RefundStatus } from '../src/common/contracts';
import { Payment, Refund } from '../src/modules/payments';
import { STRIPE_GATEWAY } from '../src/modules/payments/stripe-gateway';
import { signStripePayload } from '../src/modules/payments/stripe-signature';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';
import { FakeStripe } from './support/fake-stripe';
import { TEST_ENV } from './support/test-env';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');
const FARE = 40_000;
const NIGHT = 30_000;

/**
 * BON-01: the admin analytics dashboard, bookings and revenue per provider over a period counted by
 * payment date. Payments happen "today" in every suite, so assertions narrow to this suite's own
 * airline (code AY) and hotel rather than the period's totals. Travel month: October 2031.
 */
describe('Admin analytics (e2e): BON-01', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const stripe = new FakeStripe();
  let payments: Model<Payment>;
  let refunds: Model<Refund>;
  let admin: LoggedIn;
  let traveller: LoggedIn;
  let airlineId: string;
  let hotelId: string;
  const today = new Date().toISOString().slice(0, 10);
  const PERIOD = `from=${today}&to=${today}`;

  let evt = 0;
  const pay = async (type: 'flight' | 'hotel', id: string) => {
    const shown = await http()
      .get(`/api/bookings/${type}/${id}/policies`)
      .set('Cookie', traveller.cookie)
      .expect(200);
    await http()
      .post(`/api/bookings/${type}/${id}/accept-policies`)
      .set('Cookie', traveller.cookie)
      .send({ accepted: true, version: shown.body.version })
      .expect(200);
    const paid = await http()
      .post('/api/payments')
      .set('Cookie', traveller.cookie)
      .send({ bookingType: type.toUpperCase(), bookingId: id })
      .expect(201);
    const pi = (await payments.findById(paid.body.id).lean())!
      .stripePaymentIntentId;
    stripe.setStatus(pi, 'succeeded');
    const body = JSON.stringify({
      id: `evt_admin_analytics_${++evt}`,
      object: 'event',
      created: Math.floor(Date.now() / 1000),
      type: 'payment_intent.succeeded',
      data: {
        object: { id: pi, object: 'payment_intent', status: 'succeeded' },
      },
    });
    await http()
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set(
        'Stripe-Signature',
        signStripePayload(Buffer.from(body), TEST_ENV.STRIPE_WEBHOOK_SECRET),
      )
      .send(body)
      .expect(200);
  };

  const analytics = (who: LoggedIn | null, query = PERIOD) => {
    const req = http().get(`/api/admin/analytics?${query}`);
    if (who) req.set('Cookie', who.cookie);
    return req;
  };
  const rowOf = (body: { providers: { id: string }[] }, id: string) =>
    body.providers.find((p) => p.id === id);

  beforeAll(async () => {
    app = await createTestApp(
      [],
      [{ provide: STRIPE_GATEWAY, useValue: stripe }],
    );
    payments = app.get(getModelToken(Payment.name));
    refunds = app.get(getModelToken(Refund.name));
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    admin = await loginAs(app, Role.Admin);
    traveller = await loginAs(app, Role.User);

    const airline = await http()
      .post('/api/airlines')
      .set('x-dev-user', 'ADMIN')
      .send({ name: 'Analytics Air', code: 'AY' })
      .expect(201);
    airlineId = airline.body.id as string;
    const mod = `AIRLINE_MODERATOR:${new Types.ObjectId().toHexString()}:${airlineId}`;
    // Cancelling any time before departure refunds the whole fare.
    await http()
      .put(`/api/airlines/${airlineId}/cancellation-policy`)
      .set('x-dev-user', mod)
      .send({ tiers: [{ daysBefore: 0, refundPercent: 100 }] })
      .expect(200);
    const flight = await http()
      .post('/api/flights')
      .set('x-dev-user', mod)
      .send({
        flightNumber: 'AY200',
        from: 'CAI',
        to: 'DXB',
        departureLocal: '2031-10-12T10:00',
        arrivalLocal: '2031-10-12T14:15',
      })
      .expect(201);
    const cabin = await http()
      .post(`/api/flights/${flight.body.id}/cabins`)
      .set('x-dev-user', mod)
      .send({
        class: 'ECONOMY',
        totalSeats: 20,
        priceMinor: FARE,
        freeBags: 1,
        maxKgPerBag: 23,
      })
      .expect(201);
    const leg = {
      flightId: flight.body.id as string,
      cabinId: (cabin.body.cabins as { id: string }[])[0].id,
    };
    const hold = async (n: number) =>
      (
        await http()
          .post('/api/flight-bookings/hold')
          .set('Cookie', traveller.cookie)
          .send({
            outbound: leg,
            passengers: [
              {
                type: 'ADULT',
                firstName: 'Mona',
                lastName: 'Adel',
                dateOfBirth: '1990-05-01',
                documentNumber: `AY${Date.now()}${n}`,
              },
            ],
          })
          .expect(201)
      ).body.id as string;
    const kept = await hold(1);
    await pay('flight', kept);
    const cancelled = await hold(2);
    await pay('flight', cancelled);
    await http()
      .post(`/api/flight-bookings/${cancelled}/cancel`)
      .set('Cookie', traveller.cookie)
      .expect(200);
    // A booking that was never paid is not revenue.
    await hold(3);

    hotelId = (
      await http()
        .post('/api/hotels')
        .set('x-dev-user', 'ADMIN')
        .send({
          name: 'Analytics Hotel',
          address: '9 Nile street',
          cityId: 'cairo',
        })
        .expect(201)
    ).body.id as string;
    const hotelMod = `HOTEL_MODERATOR:${new Types.ObjectId().toHexString()}:${hotelId}`;
    await http()
      .put(`/api/hotels/${hotelId}/policies`)
      .set('x-dev-user', hotelMod)
      .send({
        checkInTime: '14:00',
        checkOutTime: '12:00',
        cancellationTiers: [],
      })
      .expect(200);
    const room = await http()
      .post(`/api/hotels/${hotelId}/rooms`)
      .set('x-dev-user', hotelMod)
      .send({
        number: 'AN1',
        type: 'Double',
        beds: 2,
        maxOccupancy: 2,
        priceMinor: NIGHT,
      })
      .expect(201);
    await http()
      .post(`/api/hotels/${hotelId}/rooms/${room.body.id}/availability`)
      .set('x-dev-user', hotelMod)
      .send({ ranges: [{ from: '2031-10-01', to: '2031-11-01' }] })
      .expect(201);
    const reservation = (
      await http()
        .post('/api/hotel-bookings')
        .set('Cookie', traveller.cookie)
        .send({
          hotelId,
          checkIn: '2031-10-20',
          checkOut: '2031-10-22',
          rooms: [{ roomId: room.body.id as string, adults: 2 }],
        })
        .expect(201)
    ).body.id as string;
    await pay('hotel', reservation);
  });

  afterAll(async () => {
    await app.close();
  });

  it('BON-01 shows paid bookings, cancellations and revenue net of refunds per provider', async () => {
    const res = await analytics(admin).expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body).toMatchObject({
      from: today,
      to: today,
      currency: TEST_ENV.PLATFORM_CURRENCY,
    });
    expect(rowOf(res.body, airlineId)).toEqual({
      type: 'AIRLINE',
      id: airlineId,
      name: 'Analytics Air',
      bookings: 2,
      cancelled: 1,
      grossMinor: 2 * FARE,
      refundedMinor: FARE,
      netMinor: FARE,
    });
    expect(rowOf(res.body, hotelId)).toEqual({
      type: 'HOTEL',
      id: hotelId,
      name: 'Analytics Hotel',
      bookings: 1,
      cancelled: 0,
      grossMinor: 2 * NIGHT,
      refundedMinor: 0,
      netMinor: 2 * NIGHT,
    });
    // The totals cover every provider, so they include at least this suite's own.
    expect(res.body.totals.bookings).toBeGreaterThanOrEqual(3);
    expect(res.body.totals.netMinor).toBe(
      (res.body.providers as { netMinor: number }[]).reduce(
        (n, p) => n + p.netMinor,
        0,
      ),
    );
  });

  it('BON-01 ignores a failed refund', async () => {
    const refund = (await refunds
      .findOne({ status: RefundStatus.Pending, amountMinor: FARE })
      .sort({ _id: -1 })
      .lean())!;
    await refunds.updateOne(
      { _id: refund._id },
      { $set: { status: RefundStatus.Failed } },
    );
    const res = await analytics(admin).expect(200);
    expect(rowOf(res.body, airlineId)).toMatchObject({
      refundedMinor: 0,
      netMinor: 2 * FARE,
    });
    await refunds.updateOne(
      { _id: refund._id },
      { $set: { status: RefundStatus.Pending } },
    );
  });

  it('BON-01 leaves out payments outside the period', async () => {
    const res = await analytics(admin, 'from=2031-10-01&to=2031-10-31').expect(
      200,
    );
    expect(rowOf(res.body, airlineId)).toBeUndefined();
    expect(rowOf(res.body, hotelId)).toBeUndefined();
  });

  it('BON-01 is for admins only', async () => {
    await analytics(null).expect(401);
    await analytics(traveller).expect(403);
  });

  it('BON-01 rejects a missing, invalid, backwards or too long period', async () => {
    await analytics(admin, `from=${today}`).expect(400);
    await analytics(admin, 'from=2028-02-30&to=2028-03-01').expect(400);
    const back = await analytics(admin, 'from=2028-02-01&to=2028-01-31').expect(
      400,
    );
    expect(JSON.stringify(back.body)).toContain('to must be on or after from');
    await analytics(admin, 'from=2028-01-01&to=2029-01-01').expect(400);
  });
});
