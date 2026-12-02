import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { BookingStatus } from '../src/common/contracts';
import { FlightBooking } from '../src/modules/bookings';
import { Payment } from '../src/modules/payments';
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
const FARE = 10_000;

interface Leg {
  flightId: string;
  cabinId: string;
}

/** Local wall time in Paris, `days` from now, e.g. "2026-12-07T10:00" (both airports use Paris time). */
const paris = (days: number, hour: number, minute = 0) =>
  DateTime.now()
    .setZone('Europe/Paris')
    .plus({ days })
    .set({ hour, minute, second: 0, millisecond: 0 })
    .toFormat("yyyy-LL-dd'T'HH:mm");

const parisDate = (local: string) =>
  DateTime.fromISO(local, { zone: 'Europe/Paris' }).toJSDate();

/**
 * FLT-05: a booking copies its flight's times when the seats are held (FLT-12). When a moderator moves
 * the flight, those copies (segments[].departureUtc/arrivalUtc, startsAt, endsAt) must follow, because
 * the cancellation window, the refund tier, the completion job and the e-ticket all read them.
 */
describe('Flight time change updates its bookings (e2e): FLT-05', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const stripe = new FakeStripe();
  let bookings: Model<FlightBooking>;
  let payments: Model<Payment>;
  let moderator: LoggedIn;

  let doc = 7_000_000;
  const adult = () => ({
    type: 'ADULT',
    firstName: 'Mona',
    lastName: 'Adel',
    dateOfBirth: '1990-05-01',
    documentNumber: `S${doc++}`,
  });

  let evt = 0;
  const succeeded = (pi: string) => {
    stripe.setStatus(pi, 'succeeded');
    const body = JSON.stringify({
      id: `evt_flt05_sync_${++evt}`,
      object: 'event',
      created: Math.floor(Date.now() / 1000),
      type: 'payment_intent.succeeded',
      data: {
        object: { id: pi, object: 'payment_intent', status: 'succeeded' },
      },
    });
    return http()
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set(
        'Stripe-Signature',
        signStripePayload(Buffer.from(body), TEST_ENV.STRIPE_WEBHOOK_SECRET),
      )
      .send(body)
      .expect(200);
  };

  const hold = async (who: LoggedIn, outbound: Leg, back?: Leg) => {
    const held = await http()
      .post('/api/flight-bookings/hold')
      .set('Cookie', who.cookie)
      .send({
        outbound,
        ...(back ? { return: back } : {}),
        passengers: [adult()],
      })
      .expect(201);
    return held.body.id as string;
  };

  const bookAndPay = async (who: LoggedIn, outbound: Leg, back?: Leg) => {
    const bookingId = await hold(who, outbound, back);
    const shown = await http()
      .get(`/api/bookings/flight/${bookingId}/policies`)
      .set('Cookie', who.cookie)
      .expect(200);
    await http()
      .post(`/api/bookings/flight/${bookingId}/accept-policies`)
      .set('Cookie', who.cookie)
      .send({ accepted: true, version: shown.body.version })
      .expect(200);
    const paid = await http()
      .post('/api/payments')
      .set('Cookie', who.cookie)
      .send({ bookingType: 'FLIGHT', bookingId })
      .expect(201);
    const pi = (await payments.findById(paid.body.id).lean())!
      .stripePaymentIntentId;
    await succeeded(pi);
    return bookingId;
  };

  const getBooking = (who: LoggedIn, id: string) =>
    http()
      .get(`/api/flight-bookings/${id}`)
      .set('Cookie', who.cookie)
      .expect(200);

  const quote = (who: LoggedIn, id: string) =>
    http()
      .get(`/api/flight-bookings/${id}/refund-quote`)
      .set('Cookie', who.cookie)
      .expect(200);

  const edit = (flightId: string, body: object) =>
    http()
      .patch(`/api/flights/${flightId}`)
      .set('Cookie', moderator.cookie)
      .send(body)
      .expect(200);

  async function newFlight(
    number: string,
    from: string,
    to: string,
    dep: string,
    arr: string,
  ): Promise<Leg> {
    const created = await http()
      .post('/api/flights')
      .set('Cookie', moderator.cookie)
      .send({
        flightNumber: number,
        from,
        to,
        departureLocal: dep,
        arrivalLocal: arr,
      })
      .expect(201);
    const withCabin = await http()
      .post(`/api/flights/${created.body.id}/cabins`)
      .set('Cookie', moderator.cookie)
      .send({
        class: 'ECONOMY',
        totalSeats: 50,
        priceMinor: FARE,
        freeBags: 1,
        maxKgPerBag: 23,
      })
      .expect(201);
    return {
      flightId: created.body.id as string,
      cabinId: (withCabin.body.cabins as { id: string }[])[0].id,
    };
  }

  beforeAll(async () => {
    app = await createTestApp(
      [],
      [{ provide: STRIPE_GATEWAY, useValue: stripe }],
    );
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    bookings = app.get(getModelToken(FlightBooking.name));
    payments = app.get(getModelToken(Payment.name));

    const admin = await loginAs(app, Role.Admin);
    const airline = await http()
      .post('/api/airlines')
      .set('Cookie', admin.cookie)
      .send({ name: 'Sync Air', code: 'FY' })
      .expect(201);
    moderator = await loginAs(app, Role.AirlineModerator, {
      providerId: airline.body.id as string,
    });
    // 100% from 2000 days out, 50% from 7 days out, nothing closer than that.
    await http()
      .put(`/api/airlines/${airline.body.id}/cancellation-policy`)
      .set('Cookie', moderator.cookie)
      .send({
        tiers: [
          { daysBefore: 7, refundPercent: 50 },
          { daysBefore: 2000, refundPercent: 100 },
        ],
      })
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a moved flight moves its Confirmed booking: the booking shows the new times, and the refund quote and cancel use the new departure', async () => {
    const leg = await newFlight(
      'FY100',
      'CDG',
      'FRA',
      '2028-06-10T10:00',
      '2028-06-10T11:15',
    );
    const owner = await loginAs(app, Role.User);
    const id = await bookAndPay(owner, leg);

    // Far from departure: the 50% tier applies (at least 7 days out).
    expect((await quote(owner, id)).body.refundPercent).toBe(50);

    const newDep = paris(3, 10);
    const newArr = paris(3, 11, 15);
    await edit(leg.flightId, { departureLocal: newDep, arrivalLocal: newArr });

    const shown = await getBooking(owner, id);
    const segment = (
      shown.body as { segments: { departureUtc: string; arrivalUtc: string }[] }
    ).segments[0];
    expect(segment.departureUtc).toBe(parisDate(newDep).toISOString());
    expect(segment.arrivalUtc).toBe(parisDate(newArr).toISOString());
    const stored = (await bookings.findById(id).lean())!;
    expect(stored.startsAt).toEqual(parisDate(newDep));
    expect(stored.endsAt).toEqual(parisDate(newArr));

    // Three days out: below the 7-day tier, so nothing is refunded, and the quote says so.
    const after = await quote(owner, id);
    expect(after.body.refundPercent).toBe(0);
    expect(after.body.daysBefore).toBeLessThan(7);

    await http()
      .post(`/api/flight-bookings/${id}/cancel`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect((await bookings.findById(id).lean())!.status).toBe(
      BookingStatus.Cancelled,
    );
  });

  it('a Pending Payment hold follows the flight too, and a Cancelled booking keeps the times it had', async () => {
    const leg = await newFlight(
      'FY101',
      'CDG',
      'FRA',
      '2028-06-11T10:00',
      '2028-06-11T11:15',
    );
    const holder = await loginAs(app, Role.User);
    const canceller = await loginAs(app, Role.User);
    const holdId = await hold(holder, leg);
    const cancelledId = await bookAndPay(canceller, leg);
    await http()
      .post(`/api/flight-bookings/${cancelledId}/cancel`)
      .set('Cookie', canceller.cookie)
      .expect(200);
    const cancelledBefore = (await bookings.findById(cancelledId).lean())!;

    await edit(leg.flightId, {
      departureLocal: '2028-06-12T09:00',
      arrivalLocal: '2028-06-12T10:15',
    });

    const held = (await bookings.findById(holdId).lean())!;
    expect(held.status).toBe(BookingStatus.PendingPayment);
    expect(held.startsAt).toEqual(new Date('2028-06-12T07:00:00.000Z'));
    expect(held.endsAt).toEqual(new Date('2028-06-12T08:15:00.000Z'));
    expect(held.segments[0].departureUtc).toEqual(held.startsAt);
    const cancelledAfter = (await bookings.findById(cancelledId).lean())!;
    expect(cancelledAfter.startsAt).toEqual(cancelledBefore.startsAt);
    expect(cancelledAfter.segments[0].departureUtc).toEqual(
      cancelledBefore.segments[0].departureUtc,
    );
  });

  it('a round trip where only the return flight moves keeps startsAt and changes endsAt', async () => {
    const out = await newFlight(
      'FY200',
      'CDG',
      'FRA',
      '2028-07-01T08:00',
      '2028-07-01T09:15',
    );
    const back = await newFlight(
      'FY201',
      'FRA',
      'CDG',
      '2028-07-10T18:00',
      '2028-07-10T19:15',
    );
    const owner = await loginAs(app, Role.User);
    const id = await bookAndPay(owner, out, back);
    const before = (await bookings.findById(id).lean())!;
    expect(before.segments).toHaveLength(2);

    await edit(back.flightId, {
      departureLocal: '2028-07-12T20:00',
      arrivalLocal: '2028-07-12T21:30',
    });

    const after = (await bookings.findById(id).lean())!;
    expect(after.startsAt).toEqual(before.startsAt);
    expect(after.segments[0].departureUtc).toEqual(
      before.segments[0].departureUtc,
    );
    expect(after.segments[0].arrivalUtc).toEqual(before.segments[0].arrivalUtc);
    expect(after.segments[1].departureUtc).toEqual(
      new Date('2028-07-12T18:00:00.000Z'),
    );
    expect(after.segments[1].arrivalUtc).toEqual(
      new Date('2028-07-12T19:30:00.000Z'),
    );
    expect(after.endsAt).toEqual(new Date('2028-07-12T19:30:00.000Z'));

    const shown = await getBooking(owner, id);
    expect(
      (shown.body as { segments: { departureUtc: string }[] }).segments[1]
        .departureUtc,
    ).toBe('2028-07-12T18:00:00.000Z');
  });

  it('a round trip where only the outbound flight moves changes startsAt and keeps endsAt', async () => {
    const out = await newFlight(
      'FY300',
      'CDG',
      'FRA',
      '2028-08-01T08:00',
      '2028-08-01T09:15',
    );
    const back = await newFlight(
      'FY301',
      'FRA',
      'CDG',
      '2028-08-10T18:00',
      '2028-08-10T19:15',
    );
    const owner = await loginAs(app, Role.User);
    const id = await bookAndPay(owner, out, back);
    const before = (await bookings.findById(id).lean())!;

    await edit(out.flightId, {
      departureLocal: '2028-08-02T06:00',
      arrivalLocal: '2028-08-02T07:15',
    });

    const after = (await bookings.findById(id).lean())!;
    expect(after.startsAt).toEqual(new Date('2028-08-02T04:00:00.000Z'));
    expect(after.endsAt).toEqual(before.endsAt);
    expect(after.segments[1].departureUtc).toEqual(
      before.segments[1].departureUtc,
    );
  });
});
