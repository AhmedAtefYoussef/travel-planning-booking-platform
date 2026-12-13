import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { BookingStatus, NotificationType } from '../src/common/contracts';
import { FlightBooking } from '../src/modules/bookings';
import { FlightChangesService } from '../src/modules/bookings/flight-changes.service';
import { FlightChange } from '../src/modules/bookings/schemas/flight-change.schema';
import { SeatAssignment } from '../src/modules/bookings/schemas/seat-assignment.schema';
import { Flight } from '../src/modules/flights';
import { Notification } from '../src/modules/notifications';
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
const BASE_FARE = 100_000;

/**
 * FLT-27 (bonus): change a Confirmed booking's flight or date (same route, cabin and airline). A higher
 * fare is paid through PAY-01 against the change; a lower one is refunded to the original payment
 * (PAY-03); the booking is never half changed; a later cancellation refunds each payment in its own slot
 * and never more than was paid. Own airline and dates (May 2029).
 */
describe('Flight change (e2e): FLT-27', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const stripe = new FakeStripe();
  let payments: Model<Payment>;
  let refunds: Model<Refund>;
  let bookings: Model<FlightBooking>;
  let changes: Model<FlightChange>;
  let seatDocs: Model<SeatAssignment>;
  let flights: Model<Flight>;
  let notifications: Model<Notification>;
  let owner: LoggedIn;
  let stranger: LoggedIn;
  let mod: string;
  let airlineId: string;

  type Leg = { flightId: string; cabinId: string };
  let base: Leg;
  let dearer: Leg;
  let cheaper: Leg;
  let sameFare: Leg;
  let elsewhere: Leg;
  let lastSeat: Leg;

  let doc = 3_000_000;
  const adult = () => ({
    type: 'ADULT',
    firstName: 'Mona',
    lastName: 'Adel',
    dateOfBirth: '1990-05-01',
    documentNumber: `G${doc++}`,
  });

  let evt = 0;
  const succeeded = (pi: string) => {
    stripe.setStatus(pi, 'succeeded');
    const body = JSON.stringify({
      id: `evt_change_${++evt}`,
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

  const pay = async (who: LoggedIn, bookingType: string, bookingId: string) => {
    const paid = await http()
      .post('/api/payments')
      .set('Cookie', who.cookie)
      .send({ bookingType, bookingId })
      .expect(201);
    const payment = (await payments.findById(paid.body.id).lean())!;
    await succeeded(payment.stripePaymentIntentId);
    return payment;
  };

  /** Hold, accept the policies, pay and confirm through the webhook (PAY-01, PAY-02). */
  const confirmed = async (who: LoggedIn, leg: Leg = base) => {
    const held = await http()
      .post('/api/flight-bookings/hold')
      .set('Cookie', who.cookie)
      .send({ outbound: leg, passengers: [adult()] })
      .expect(201);
    const id = held.body.id as string;
    const shown = await http()
      .get(`/api/bookings/flight/${id}/policies`)
      .set('Cookie', who.cookie)
      .expect(200);
    await http()
      .post(`/api/bookings/flight/${id}/accept-policies`)
      .set('Cookie', who.cookie)
      .send({ accepted: true, version: shown.body.version })
      .expect(200);
    await pay(who, 'FLIGHT', id);
    const booking = (await bookings.findById(id).lean())!;
    expect(booking.status).toBe(BookingStatus.Confirmed);
    return booking;
  };

  const change = (who: LoggedIn | null, id: string, body: object) => {
    const req = http().patch(`/api/flight-bookings/${id}/change-flight`);
    if (who) req.set('Cookie', who.cookie);
    return req.send(body);
  };
  const seatsLeft = async (flightId: string) =>
    (await flights.findById(flightId).lean())!.cabins[0].seatsAvailable;
  const refundsOf = async (paymentId: Types.ObjectId) =>
    (await refunds.find({ paymentId }).lean().exec()).sort(
      (a, b) => a.amountMinor - b.amountMinor,
    );

  async function flightOf(
    number: string,
    day: string,
    priceMinor: number,
    to = 'LHR',
    totalSeats = 40,
  ): Promise<Leg> {
    const f = await http()
      .post('/api/flights')
      .set('x-dev-user', mod)
      .send({
        flightNumber: number,
        from: 'CAI',
        to,
        departureLocal: `2029-05-${day}T09:00`,
        arrivalLocal: `2029-05-${day}T13:00`,
      })
      .expect(201);
    const cabin = await http()
      .post(`/api/flights/${f.body.id}/cabins`)
      .set('x-dev-user', mod)
      .send({
        class: 'ECONOMY',
        totalSeats,
        priceMinor,
        freeBags: 1,
        maxKgPerBag: 23,
      })
      .expect(201);
    return {
      flightId: f.body.id as string,
      cabinId: (cabin.body.cabins as { id: string }[])[0].id,
    };
  }

  beforeAll(async () => {
    app = await createTestApp(
      [],
      [{ provide: STRIPE_GATEWAY, useValue: stripe }],
    );
    payments = app.get(getModelToken(Payment.name));
    refunds = app.get(getModelToken(Refund.name));
    bookings = app.get(getModelToken(FlightBooking.name));
    changes = app.get(getModelToken(FlightChange.name));
    seatDocs = app.get(getModelToken(SeatAssignment.name));
    flights = app.get(getModelToken(Flight.name));
    notifications = app.get(getModelToken(Notification.name));
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    owner = await loginAs(app, Role.User);
    stranger = await loginAs(app, Role.User);

    const airline = await http()
      .post('/api/airlines')
      .set('x-dev-user', 'ADMIN')
      .send({ name: 'Change Air', code: 'KG' })
      .expect(201);
    airlineId = airline.body.id as string;
    mod = `AIRLINE_MODERATOR:${new Types.ObjectId().toHexString()}:${airlineId}`;
    await http()
      .put(`/api/airlines/${airlineId}/cancellation-policy`)
      .set('x-dev-user', mod)
      .send({
        tiers: [
          { daysBefore: 7, refundPercent: 50 },
          { daysBefore: 3000, refundPercent: 100 },
        ],
      })
      .expect(200);
    base = await flightOf('KG400', '20', BASE_FARE);
    dearer = await flightOf('KG401', '21', 130_000);
    cheaper = await flightOf('KG402', '22', 90_000);
    sameFare = await flightOf('KG403', '23', BASE_FARE);
    elsewhere = await flightOf('KG404', '24', BASE_FARE, 'DXB');
    lastSeat = await flightOf('KG405', '25', BASE_FARE, 'LHR', 1);
  });

  afterAll(async () => {
    await app.close();
  });

  it('a higher fare holds the new seats, is paid like a booking, then swaps in; the old seats and chosen seats go back', async () => {
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    await http()
      .patch(`/api/flight-bookings/${id}/seat`)
      .set('Cookie', owner.cookie)
      .send({ segmentIndex: 0, passengerIndex: 0, seat: '1A' })
      .expect(200);
    const baseBefore = await seatsLeft(base.flightId);
    const dearBefore = await seatsLeft(dearer.flightId);

    const res = await change(owner, id, dearer).expect(200);
    expect(res.body).toMatchObject({
      status: 'PENDING_PAYMENT',
      differenceMinor: 30_000,
      newTotalMinor: 130_000,
      fromFlightNumber: 'KG400',
      toFlightNumber: 'KG401',
    });
    // Held, but the booking is still on the old flight until the payment confirms.
    expect(await seatsLeft(dearer.flightId)).toBe(dearBefore - 1);
    expect(await seatsLeft(base.flightId)).toBe(baseBefore);
    expect((await bookings.findById(id).lean())!.segments[0].flightId).toEqual(
      booking.segments[0].flightId,
    );

    const payment = await pay(owner, 'FLIGHT_CHANGE', res.body.id as string);
    expect(payment.amountMinor).toBe(30_000);
    const after = (await bookings.findById(id).lean())!;
    expect(after.segments[0].flightNumber).toBe('KG401');
    expect(after.totalMinor).toBe(130_000);
    expect(after.startsAt).toEqual(after.segments[0].departureUtc);
    expect(await seatsLeft(base.flightId)).toBe(baseBefore + 1);
    expect(await seatsLeft(dearer.flightId)).toBe(dearBefore - 1);
    // FLT-28: the seat chosen on the old flight no longer blocks it.
    expect(
      await seatDocs.countDocuments({
        bookingId: booking._id,
        flightId: new Types.ObjectId(base.flightId),
      }),
    ).toBe(0);
    expect((await changes.findById(res.body.id).lean())!.status).toBe(
      BookingStatus.Confirmed,
    );

    // One change per booking.
    const again = await change(owner, id, cheaper).expect(409);
    expect((again.body as { code: string }).code).toBe('CHANGE_ALREADY_USED');

    // Cancelling now refunds each payment in its own slot (50% tier), never more than was paid.
    const quoted = await http()
      .get(`/api/flight-bookings/${id}/refund-quote`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(quoted.body.amountMinor).toBe(65_000);
    const cancelled = await http()
      .post(`/api/flight-bookings/${id}/cancel`)
      .set('Cookie', owner.cookie)
      .expect(200);
    // The refund shown on the booking is the sum of the two, as quoted.
    expect(cancelled.body.refund.amountMinor).toBe(quoted.body.amountMinor);
    const original = (await payments.findById(after.paymentId).lean())!;
    const extra = await refunds.find({ paymentId: payment._id }).lean();
    expect((await refundsOf(original._id)).map((r) => r.amountMinor)).toEqual([
      50_000,
    ]);
    expect(extra.map((r) => r.amountMinor)).toEqual([15_000]);
    expect(await seatsLeft(dearer.flightId)).toBe(dearBefore);

    // BON-01: revenue counts both payments and both refunds: paid 130000, refunded 65000.
    const admin = await loginAs(app, Role.Admin);
    const day = new Date().toISOString().slice(0, 10);
    const report = await http()
      .get(`/api/admin/analytics?from=${day}&to=${day}`)
      .set('Cookie', admin.cookie)
      .expect(200);
    const row = (
      report.body.providers as {
        id: string;
        grossMinor: number;
        refundedMinor: number;
      }[]
    ).find((p) => p.id === airlineId);
    expect(row).toMatchObject({ grossMinor: 130_000, refundedMinor: 65_000 });
  });

  it('a lower fare swaps at once and refunds the difference to the original payment; cancelling later stays within what was paid', async () => {
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    const res = await change(owner, id, cheaper).expect(200);
    expect(res.body).toMatchObject({
      status: 'CONFIRMED',
      differenceMinor: -10_000,
      newTotalMinor: 90_000,
      holdExpiresAt: null,
    });
    expect(res.body.refundId).toEqual(expect.any(String));
    const after = (await bookings.findById(id).lean())!;
    expect(after.segments[0].flightNumber).toBe('KG402');
    expect(after.totalMinor).toBe(90_000);
    const fare = (await refundsOf(after.paymentId!)).map((r) => r.amountMinor);
    expect(fare).toEqual([10_000]);
    // The notice for a change refund points at the bookings list, not at a page for the change id.
    const notice = await notifications
      .findOne({
        userId: new Types.ObjectId(owner.userId),
        type: NotificationType.RefundIssued,
      })
      .sort({ createdAt: -1 })
      .lean();
    expect(notice?.link).toBe('/bookings');

    await http()
      .post(`/api/flight-bookings/${id}/cancel`)
      .set('Cookie', owner.cookie)
      .expect(200);
    const all = await refundsOf(after.paymentId!);
    expect(all.map((r) => r.amountMinor)).toEqual([10_000, 45_000]);
    expect(all.reduce((n, r) => n + r.amountMinor, 0)).toBeLessThanOrEqual(
      BASE_FARE,
    );
  });

  it('an equal fare swaps at once with no payment and no refund', async () => {
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    const res = await change(owner, id, sameFare).expect(200);
    expect(res.body).toMatchObject({
      status: 'CONFIRMED',
      differenceMinor: 0,
      refundId: null,
    });
    expect((await bookings.findById(id).lean())!.segments[0].flightNumber).toBe(
      'KG403',
    );
    expect(await refundsOf(booking.paymentId!)).toEqual([]);
  });

  it('refuses what a change may not do', async () => {
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    await change(null, id, dearer).expect(401);
    await change(stranger, id, dearer).expect(404);
    await change(owner, new Types.ObjectId().toHexString(), dearer).expect(404);
    await change(owner, id, { flightId: 'nope', cabinId: 'x' }).expect(400);
    const other = (await change(owner, id, elsewhere).expect(409)).body as {
      code: string;
    };
    expect(other.code).toBe('CHANGE_NOT_ALLOWED');
    const same = (await change(owner, id, base).expect(409)).body as {
      code: string;
    };
    expect(same.code).toBe('CHANGE_NOT_ALLOWED');
    // A second return segment does not exist on a one-way booking.
    await change(owner, id, { ...dearer, segmentIndex: 1 }).expect(409);
    // Nothing moved.
    const unchanged = (await bookings.findById(id).lean())!;
    expect(unchanged.segments[0].flightNumber).toBe('KG400');
    expect(await changes.countDocuments({ bookingId: booking._id })).toBe(0);

    // Not confirmed: a hold awaiting payment cannot be changed.
    const held = await http()
      .post('/api/flight-bookings/hold')
      .set('Cookie', owner.cookie)
      .send({ outbound: base, passengers: [adult()] })
      .expect(201);
    const pending = (
      await change(owner, held.body.id as string, dearer).expect(409)
    ).body as { code: string };
    expect(pending.code).toBe('BOOKING_NOT_CONFIRMED');
  });

  it('sold out is 409 INSUFFICIENT_INVENTORY and leaves the booking and seats alone', async () => {
    await confirmed(stranger, lastSeat); // takes the only seat
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    const before = await seatsLeft(base.flightId);
    const res = await change(owner, id, lastSeat).expect(409);
    expect((res.body as { code: string }).code).toBe('INSUFFICIENT_INVENTORY');
    expect(await seatsLeft(base.flightId)).toBe(before);
    expect(await changes.countDocuments({ bookingId: booking._id })).toBe(0);
  });

  it('two simultaneous changes: exactly one wins', async () => {
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    const results = await Promise.all([
      change(owner, id, sameFare),
      change(owner, id, cheaper),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await changes.countDocuments({ bookingId: booking._id })).toBe(1);
  });

  it('an unpaid change expires after its 10 minutes and gives the new seats back; a late payment is refunded in full', async () => {
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    const before = await seatsLeft(dearer.flightId);
    const res = await change(owner, id, dearer).expect(200);
    expect(await seatsLeft(dearer.flightId)).toBe(before - 1);
    // Pay while the hold is open (the PaymentIntent exists), then let the 10 minutes pass.
    const paid = await http()
      .post('/api/payments')
      .set('Cookie', owner.cookie)
      .send({ bookingType: 'FLIGHT_CHANGE', bookingId: res.body.id })
      .expect(201);
    await changes.updateOne(
      { _id: res.body.id },
      { $set: { holdExpiresAt: new Date(Date.now() - 1000) } },
    );
    expect(
      await app.get(FlightChangesService).expireHolds(new Date()),
    ).toBeGreaterThanOrEqual(1);
    expect(await seatsLeft(dearer.flightId)).toBe(before);
    expect((await changes.findById(res.body.id).lean())!.status).toBe(
      BookingStatus.Expired,
    );
    // Stripe captures the payment afterwards: the booking stays as it was, the payment is refunded.
    const payment = (await payments.findById(paid.body.id).lean())!;
    await succeeded(payment.stripePaymentIntentId);
    expect((await bookings.findById(id).lean())!.segments[0].flightNumber).toBe(
      'KG400',
    );
    const late = await refundsOf(payment._id);
    expect(late.map((r) => r.amountMinor)).toEqual([30_000]);
    // The expired attempt does not use up the booking's one change: a new one is accepted.
    const retry = await change(owner, id, cheaper).expect(200);
    expect(retry.body.status).toBe('CONFIRMED');
    expect(await changes.countDocuments({ bookingId: booking._id })).toBe(2);
  });

  it('when the airline cancels the new flight after a paid change, both payments are refunded in full (FLT-06)', async () => {
    const newer = await flightOf('KG406', '26', 130_000);
    const booking = await confirmed(owner);
    const id = booking._id.toHexString();
    const res = await change(owner, id, newer).expect(200);
    const extra = await pay(owner, 'FLIGHT_CHANGE', res.body.id as string);
    await http()
      .post(`/api/flights/${newer.flightId}/cancel`)
      .set('x-dev-user', mod)
      .expect(200);
    const after = (await bookings.findById(id).lean())!;
    expect(after.status).toBe(BookingStatus.Cancelled);
    expect(
      (await refundsOf(after.paymentId!)).map((r) => r.amountMinor),
    ).toEqual([BASE_FARE]);
    expect((await refundsOf(extra._id)).map((r) => r.amountMinor)).toEqual([
      30_000,
    ]);
  });
});
