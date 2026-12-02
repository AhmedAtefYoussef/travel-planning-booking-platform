import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { BookingStatus, RefundReason } from '../src/common/contracts';
import { FlightBooking } from '../src/modules/bookings';
import { Flight, FlightStatus } from '../src/modules/flights';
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
const FARE = 90_000;
const SEATS = 30;

/**
 * FLT-06: once the airline has cancelled a flight, its owner's own cancel and refund quote must pay the
 * 100% provider refund, even when the FLT-06 sweep has not reached (or failed on) the booking. The sweep
 * is simulated by marking the flight CANCELLED directly. Own airline code (WU) and dates (November 2029).
 */
describe('User cancel of a booking on an airline-cancelled flight (e2e): FLT-06', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const stripe = new FakeStripe();
  let payments: Model<Payment>;
  let refunds: Model<Refund>;
  let bookings: Model<FlightBooking>;
  let flights: Model<Flight>;
  let mod: string;

  let doc = 7_000_000;
  const adult = () => ({
    type: 'ADULT',
    firstName: 'Mona',
    lastName: 'Adel',
    dateOfBirth: '1990-05-01',
    documentNumber: `U${doc++}`,
  });

  let evt = 0;
  const pay = async (who: LoggedIn, id: string) => {
    const shown = await http()
      .get(`/api/bookings/flight/${id}/policies`)
      .set('Cookie', who.cookie)
      .expect(200);
    await http()
      .post(`/api/bookings/flight/${id}/accept-policies`)
      .set('Cookie', who.cookie)
      .send({ accepted: true, version: shown.body.version })
      .expect(200);
    const paid = await http()
      .post('/api/payments')
      .set('Cookie', who.cookie)
      .send({ bookingType: 'FLIGHT', bookingId: id })
      .expect(201);
    const pi = (await payments.findById(paid.body.id).lean())!
      .stripePaymentIntentId;
    stripe.setStatus(pi, 'succeeded');
    const body = JSON.stringify({
      id: `evt_unswept_cancel_${++evt}`,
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

  const confirmedBooking = async (number: string, date: string) => {
    const f = await http()
      .post('/api/flights')
      .set('x-dev-user', mod)
      .send({
        flightNumber: number,
        from: 'CAI',
        to: 'DXB',
        departureLocal: `${date}T09:00`,
        arrivalLocal: `${date}T13:15`,
      })
      .expect(201);
    const cabin = await http()
      .post(`/api/flights/${f.body.id}/cabins`)
      .set('x-dev-user', mod)
      .send({
        class: 'ECONOMY',
        totalSeats: SEATS,
        priceMinor: FARE,
        freeBags: 1,
        maxKgPerBag: 23,
      })
      .expect(201);
    const flightId = f.body.id as string;
    const cabinId = (cabin.body.cabins as { id: string }[])[0].id;
    const owner = await loginAs(app, Role.User);
    const id = (
      await http()
        .post('/api/flight-bookings/hold')
        .set('Cookie', owner.cookie)
        .send({ outbound: { flightId, cabinId }, passengers: [adult()] })
        .expect(201)
    ).body.id as string;
    await pay(owner, id);
    return { owner, id, flightId };
  };

  beforeAll(async () => {
    app = await createTestApp(
      [],
      [{ provide: STRIPE_GATEWAY, useValue: stripe }],
    );
    payments = app.get(getModelToken(Payment.name));
    refunds = app.get(getModelToken(Refund.name));
    bookings = app.get(getModelToken(FlightBooking.name));
    flights = app.get(getModelToken(Flight.name));
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    const res = await http()
      .post('/api/airlines')
      .set('x-dev-user', 'ADMIN')
      .send({ name: 'Unswept Air', code: 'WU' })
      .expect(201);
    const id = res.body.id as string;
    mod = `AIRLINE_MODERATOR:${new Types.ObjectId().toHexString()}:${id}`;
    // Tiers that refund only 10%: a cancelled flight must ignore them.
    await http()
      .put(`/api/airlines/${id}/cancellation-policy`)
      .set('x-dev-user', mod)
      .send({ tiers: [{ daysBefore: 0, refundPercent: 10 }] })
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a normal flight still refunds by the airline tier', async () => {
    const { owner, id } = await confirmedBooking('WU100', '2029-11-05');
    const quote = await http()
      .get(`/api/flight-bookings/${id}/refund-quote`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(quote.body).toMatchObject({
      refundPercent: 10,
      amountMinor: FARE / 10,
    });
    await http()
      .post(`/api/flight-bookings/${id}/cancel`)
      .set('Cookie', owner.cookie)
      .expect(200);
    const refund = (await refunds
      .findOne({ bookingId: new Types.ObjectId(id) })
      .lean())!;
    expect(refund).toMatchObject({
      amountMinor: FARE / 10,
      reason: RefundReason.UserCancellation,
    });
  });

  it('quotes and refunds 100% when the flight is already cancelled but the sweep has not run', async () => {
    const { owner, id, flightId } = await confirmedBooking(
      'WU110',
      '2029-11-06',
    );
    await flights.updateOne(
      { _id: flightId },
      { $set: { status: FlightStatus.Cancelled } },
    );

    const quote = await http()
      .get(`/api/flight-bookings/${id}/refund-quote`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(quote.body).toMatchObject({
      refundPercent: 100,
      amountMinor: FARE,
    });

    await http()
      .post(`/api/flight-bookings/${id}/cancel`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect((await bookings.findById(id).lean())!.status).toBe(
      BookingStatus.Cancelled,
    );
    const refund = (await refunds
      .findOne({ bookingId: new Types.ObjectId(id) })
      .lean())!;
    expect(refund).toMatchObject({
      amountMinor: FARE,
      refundPercent: 100,
      reason: RefundReason.ProviderCancellation,
    });
    expect(
      (await flights.findById(flightId).lean())!.cabins[0].seatsAvailable,
    ).toBe(SEATS);
  });

  it('still allows the cancel, in full, after the departure when the airline cancelled the flight', async () => {
    const { owner, id, flightId } = await confirmedBooking(
      'WU120',
      '2029-11-07',
    );
    await flights.updateOne(
      { _id: flightId },
      { $set: { status: FlightStatus.Cancelled } },
    );
    await bookings.updateOne(
      { _id: id },
      { $set: { startsAt: new Date(Date.now() - 3_600_000) } },
    );
    const quote = await http()
      .get(`/api/flight-bookings/${id}/refund-quote`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(quote.body.refundPercent).toBe(100);
    await http()
      .post(`/api/flight-bookings/${id}/cancel`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(
      (await refunds.findOne({ bookingId: new Types.ObjectId(id) }).lean())!
        .amountMinor,
    ).toBe(FARE);
  });
});
