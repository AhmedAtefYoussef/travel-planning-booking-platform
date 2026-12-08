import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import {
  BookingStatus,
  FLIGHT_PAYABLE_BOOKING,
  HOLD_DURATION_MS,
  type PayableBooking,
} from '../src/common/contracts';
import {
  BookingLifecycleService,
  FlightBooking,
} from '../src/modules/bookings';
import { Flight } from '../src/modules/flights';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

/**
 * FLT-22 seat holds, with FLT-19 passenger details, FLT-21 summary and the TRVL-144 concurrency test.
 * Own route and dates (CDG <-> HND, April 2028) so no other suite's flights appear.
 */
describe('Flight seat hold (e2e): FLT-22, FLT-19, FLT-21', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  let flights: Model<Flight>;
  let bookings: Model<FlightBooking>;
  let moderator: string;
  let traveller: LoggedIn;
  let other: LoggedIn;

  const FARE = 100_000;
  const BAG = 5_000;

  async function flight(
    flightNumber: string,
    from: string,
    to: string,
    departureLocal: string,
    arrivalLocal: string,
    totalSeats: number,
    priceMinor: number = FARE,
  ): Promise<{ flightId: string; cabinId: string }> {
    const res = await http()
      .post('/api/flights')
      .set('x-dev-user', moderator)
      .send({ flightNumber, from, to, departureLocal, arrivalLocal })
      .expect(201);
    const cabin = await http()
      .post(`/api/flights/${res.body.id}/cabins`)
      .set('x-dev-user', moderator)
      .send({
        class: 'ECONOMY',
        totalSeats,
        priceMinor,
        freeBags: 1,
        maxKgPerBag: 23,
      })
      .expect(201);
    const cabinId = (cabin.body.cabins as { id: string; class: string }[]).find(
      (c) => c.class === 'ECONOMY',
    )!.id;
    return { flightId: res.body.id as string, cabinId };
  }

  let doc = 1_000_000;
  /** Each passenger gets their own document number unless a test sets one. */
  const adult = (over: object = {}) => ({
    type: 'ADULT',
    firstName: 'Mona',
    lastName: 'Adel',
    dateOfBirth: '1990-05-01',
    documentNumber: `A${doc++}`,
    ...over,
  });
  const infant = {
    ...adult(),
    type: 'INFANT',
    firstName: 'Lina',
    dateOfBirth: '2026-06-01',
  };

  const hold = (who: LoggedIn | null, body: object) => {
    const req = http().post('/api/flight-bookings/hold');
    if (who) req.set('Cookie', who.cookie);
    return req.send(body);
  };
  const seatsLeft = async (flightId: string) =>
    (await flights.findById(flightId).lean())!.cabins[0].seatsAvailable;
  const fieldsOf = (body: { fieldErrors?: { field: string }[] }) =>
    (body.fieldErrors ?? []).map((f) => f.field);

  let small: { flightId: string; cabinId: string }; // 5 seats, for holds
  let back: { flightId: string; cabinId: string }; // HND -> CDG, 2 seats
  let race: { flightId: string; cabinId: string }; // 5 seats, for TRVL-144

  beforeAll(async () => {
    app = await createTestApp();
    flights = app.get(getModelToken(Flight.name));
    bookings = app.get(getModelToken(FlightBooking.name));
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    const airline = await http()
      .post('/api/airlines')
      .set('x-dev-user', 'ADMIN')
      .send({ name: 'Hold Test Air', code: 'HQ' })
      .expect(201);
    moderator = `AIRLINE_MODERATOR:${new Types.ObjectId().toHexString()}:${airline.body.id}`;
    await http()
      .put(`/api/airlines/${airline.body.id}/baggage-policy`)
      .set('x-dev-user', moderator)
      .send({ pricePerBagMinor: BAG, maxExtraBagsPerPassenger: 2 })
      .expect(200);
    small = await flight(
      'HQ100',
      'CDG',
      'HND',
      '2028-04-10T10:00',
      '2028-04-11T06:00',
      5,
    );
    back = await flight(
      'HQ101',
      'HND',
      'CDG',
      '2028-04-20T10:00',
      '2028-04-20T16:00',
      2,
    );
    race = await flight(
      'HQ300',
      'CDG',
      'HND',
      '2028-04-12T10:00',
      '2028-04-13T06:00',
      5,
    );
    traveller = await loginAs(app, Role.User);
    other = await loginAs(app, Role.User);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/flight-bookings/quote (FLT-21 summary)', () => {
    it('prices the party and bags without holding anything', async () => {
      const res = await http()
        .post('/api/flight-bookings/quote')
        .set('Cookie', traveller.cookie)
        .send({
          outbound: small,
          passengers: [adult({ extraBags: 1, extraBagsWeightKg: 20 }), infant],
        })
        .expect(200);
      expect(res.body).toMatchObject({
        tripType: 'ONE_WAY',
        currency: expect.stringMatching(/^[A-Z]{3}$/) as string,
        fareMinor: FARE,
        infantFareMinor: FARE / 10,
        extraBagsMinor: BAG,
        totalMinor: FARE + FARE / 10 + BAG,
      });
      expect(res.body.passengers.map((p: { type: string }) => p.type)).toEqual([
        'ADULT',
        'INFANT',
      ]);
      expect(res.body.passengers[0]).toMatchObject({
        extraBags: 1,
        extraBagsWeightKg: 20,
      });
      expect(await seatsLeft(small.flightId)).toBe(5);
    });

    it('shows each leg its own infant fare on a round trip, so the summary lines add up to the total', async () => {
      // Different fares per leg: an outbound-only infant fare would hide the return one (Session 4, SC-05).
      const RETURN_FARE = 80_010;
      const dearer = await flight(
        'HQ102',
        'HND',
        'CDG',
        '2028-04-22T10:00',
        '2028-04-22T16:00',
        5,
        RETURN_FARE,
      );
      const res = await http()
        .post('/api/flight-bookings/quote')
        .set('Cookie', traveller.cookie)
        .send({
          outbound: small,
          return: dearer,
          // No extra bags: their weight rule (FLT-19) is not what this checks.
          passengers: [adult(), infant],
        })
        .expect(200);
      const segments = res.body.segments as {
        fareMinor: number;
        seats: number;
        infantFareMinor: number;
      }[];
      expect(segments.map((s) => s.infantFareMinor)).toEqual([
        FARE / 10,
        8_001,
      ]);
      const infants = 1;
      const lines =
        segments.reduce(
          (sum, s) => sum + s.fareMinor * s.seats + s.infantFareMinor * infants,
          0,
        ) + (res.body.extraBagsMinor as number);
      expect(lines).toBe(res.body.totalMinor);
    });
  });

  describe('POST /api/flight-bookings (brief route, alias of /quote: FLT-19, FLT-21)', () => {
    // Built once: adult() numbers its documents per call, which would differ between the two calls.
    let fixed: { outbound: typeof small; passengers: object[] };
    const body = () =>
      (fixed ??= {
        outbound: small,
        passengers: [adult({ extraBags: 1, extraBagsWeightKg: 20 }), infant],
      });

    it('returns exactly what /quote returns for the same input and holds nothing', async () => {
      const quote = await http()
        .post('/api/flight-bookings/quote')
        .set('Cookie', traveller.cookie)
        .send(body())
        .expect(200);
      const alias = await http()
        .post('/api/flight-bookings')
        .set('Cookie', traveller.cookie)
        .send(body())
        .expect(200);
      expect(alias.body).toEqual(quote.body);
      expect(alias.body.totalMinor).toBe(FARE + FARE / 10 + BAG);
      expect(await seatsLeft(small.flightId)).toBe(5);
    });

    it('answers the same errors as /quote: 400 for a bad body, 401 without a session, 404 for an unknown flight', async () => {
      const bad = {
        outbound: small,
        passengers: [adult({ extraBags: 1, extraBagsWeightKg: 0 })],
      };
      const viaQuote = await http()
        .post('/api/flight-bookings/quote')
        .set('Cookie', traveller.cookie)
        .send(bad)
        .expect(400);
      const viaAlias = await http()
        .post('/api/flight-bookings')
        .set('Cookie', traveller.cookie)
        .send(bad)
        .expect(400);
      expect(fieldsOf(viaAlias.body)).toEqual(fieldsOf(viaQuote.body));
      await http().post('/api/flight-bookings').send(body()).expect(401);
      const missing = {
        outbound: { ...small, flightId: '64b7f0f0f0f0f0f0f0f0f0f0' },
        passengers: [adult()],
      };
      await http()
        .post('/api/flight-bookings')
        .set('Cookie', traveller.cookie)
        .send(missing)
        .expect(404);
    });
  });

  describe('extra baggage weight validation (FLT-19)', () => {
    it.each([0, -1, 1.5])(
      'refuses extraBagsWeightKg %p with 400 on that field',
      async (weight) => {
        const res = await http()
          .post('/api/flight-bookings/quote')
          .set('Cookie', traveller.cookie)
          .send({
            outbound: small,
            passengers: [adult({ extraBags: 1, extraBagsWeightKg: weight })],
          })
          .expect(400);
        expect(fieldsOf(res.body)).toContain('passengers[0].extraBagsWeightKg');
      },
    );
  });

  describe('passenger text fields are trimmed before validation (FLT-19)', () => {
    const blankNames = {
      firstName: '   ',
      lastName: '  ',
    };

    it('quote answers 400 with the DTO field errors for whitespace-only names', async () => {
      const res = await http()
        .post('/api/flight-bookings/quote')
        .set('Cookie', traveller.cookie)
        .send({ outbound: small, passengers: [adult(blankNames)] })
        .expect(400);
      expect(res.body.fieldErrors).toEqual(
        expect.arrayContaining([
          {
            field: 'passengers[0].firstName',
            message: 'firstName must be 1 to 100 characters',
          },
          {
            field: 'passengers[0].lastName',
            message: 'lastName must be 1 to 100 characters',
          },
        ]),
      );
    });

    it('hold answers the same 400 and holds nothing', async () => {
      const before = await seatsLeft(small.flightId);
      const res = await hold(traveller, {
        outbound: small,
        passengers: [adult(blankNames)],
      }).expect(400);
      expect(res.body.fieldErrors).toEqual(
        expect.arrayContaining([
          {
            field: 'passengers[0].lastName',
            message: 'lastName must be 1 to 100 characters',
          },
        ]),
      );
      expect(await seatsLeft(small.flightId)).toBe(before);
    });

    it('a whitespace-only document number is refused with the documentNumber message', async () => {
      const res = await http()
        .post('/api/flight-bookings/quote')
        .set('Cookie', traveller.cookie)
        .send({
          outbound: small,
          passengers: [adult({ documentNumber: '      ' })],
        })
        .expect(400);
      expect(fieldsOf(res.body)).toContain('passengers[0].documentNumber');
    });

    it('stores valid names and document numbers trimmed', async () => {
      const own = await flight(
        'HQ450',
        'CDG',
        'HND',
        '2028-05-14T10:00',
        '2028-05-15T06:00',
        2,
      );
      const res = await hold(other, {
        outbound: own,
        passengers: [
          adult({
            firstName: '  Salma ',
            lastName: ' Nour  ',
            documentNumber: ' b7654321 ',
          }),
        ],
      }).expect(201);
      const saved = await bookings.findById(res.body.id).lean();
      expect(saved!.passengers[0]).toMatchObject({
        firstName: 'Salma',
        lastName: 'Nour',
        documentNumber: 'B7654321',
      });
    });
  });

  describe('POST /api/flight-bookings/hold (FLT-22)', () => {
    it('holds the seats for 10 minutes as one Pending Payment booking; infants take no seat', async () => {
      const before = Date.now();
      const res = await hold(traveller, {
        outbound: small,
        passengers: [adult(), adult({ firstName: 'Omar' }), infant],
      }).expect(201);
      expect(res.body).toMatchObject({
        status: BookingStatus.PendingPayment,
        tripType: 'ONE_WAY',
        totalMinor: 2 * FARE + FARE / 10,
        reference: null,
      });
      const expires = new Date(res.body.holdExpiresAt as string).getTime();
      expect(expires - before).toBeGreaterThanOrEqual(HOLD_DURATION_MS - 1000);
      expect(expires - before).toBeLessThanOrEqual(HOLD_DURATION_MS + 5000);
      expect(await seatsLeft(small.flightId)).toBe(3);
    });

    it('refuses more seated passengers than remain with 409 and holds nothing', async () => {
      const res = await hold(traveller, {
        outbound: small,
        passengers: [1, 2, 3, 4].map((i) => adult({ firstName: `P${i}` })),
      }).expect(409);
      expect(res.body.code).toBe('INSUFFICIENT_INVENTORY');
      expect(await seatsLeft(small.flightId)).toBe(3);
    });

    it.each([
      [
        'a type that contradicts the date of birth',
        [adult({ dateOfBirth: '2020-01-01' })],
        'passengers[0].type',
      ],
      [
        'no adult',
        [{ ...adult(), type: 'CHILD', dateOfBirth: '2020-01-01' }],
        'passengers',
      ],
      [
        'more infants than adults',
        [adult(), infant, { ...infant, firstName: 'Nour' }],
        'passengers',
      ],
      [
        'more extra bags than the airline allows',
        [adult({ extraBags: 3, extraBagsWeightKg: 30 })],
        'passengers[0].extraBags',
      ],
      [
        'extra bags heavier than the cabin allows (23 kg per bag)',
        [adult({ extraBags: 1, extraBagsWeightKg: 24 })],
        'passengers[0].extraBagsWeightKg',
      ],
      [
        'extra bags without their weight',
        [adult({ extraBags: 1 })],
        'passengers[0].extraBagsWeightKg',
      ],
      [
        'a date of birth after today (an unborn passenger)',
        [
          adult(),
          {
            ...infant,
            documentNumber: 'U1234567',
            dateOfBirth: new Date(Date.now() + 30 * 86_400_000)
              .toISOString()
              .slice(0, 10),
          },
        ],
        'passengers[1].dateOfBirth',
      ],
      [
        'two passengers with the same document number',
        [
          adult({ documentNumber: 'D1234567' }),
          adult({ firstName: 'Twin', documentNumber: 'd1234567' }),
        ],
        'passengers[1].documentNumber',
      ],
      [
        'a date of birth more than 120 years ago',
        [adult({ dateOfBirth: '1900-01-01' })],
        'passengers[0].dateOfBirth',
      ],
      [
        'a missing document number',
        [adult({ documentNumber: '' })],
        'passengers[0].documentNumber',
      ],
    ])(
      'rejects %s with a field error and holds nothing',
      async (_l, passengers, field) => {
        const res = await hold(traveller, {
          outbound: small,
          passengers,
        }).expect(400);
        expect(fieldsOf(res.body)).toContain(field);
        expect(await seatsLeft(small.flightId)).toBe(3);
      },
    );

    it('answers 404 for an unknown flight or cabin', async () => {
      await hold(traveller, {
        outbound: {
          flightId: new Types.ObjectId().toHexString(),
          cabinId: small.cabinId,
        },
        passengers: [adult()],
      }).expect(404);
    });

    it('holds a round trip as one booking with two segments, or nothing at all', async () => {
      // The return leg has 2 seats: 3 adults fail on it, and the outbound seats stay untouched.
      const three = [1, 2, 3].map((i) => adult({ firstName: `R${i}` }));
      await hold(traveller, {
        outbound: small,
        return: back,
        passengers: three,
      }).expect(409);
      expect(await seatsLeft(small.flightId)).toBe(3);
      expect(await seatsLeft(back.flightId)).toBe(2);

      const res = await hold(traveller, {
        outbound: small,
        return: back,
        passengers: [adult({ extraBags: 1, extraBagsWeightKg: 23 })],
      }).expect(201);
      expect(res.body).toMatchObject({
        tripType: 'ROUND_TRIP',
        totalMinor: 2 * FARE + 2 * BAG, // bags are bought for each flight
      });
      expect(res.body.segments).toHaveLength(2);
      expect(await seatsLeft(small.flightId)).toBe(2);
      expect(await seatsLeft(back.flightId)).toBe(1);
    });

    it('refuses a return leg that is not the reverse route or leaves before the outbound lands', async () => {
      const res = await hold(traveller, {
        outbound: small,
        return: race, // CDG -> HND again
        passengers: [adult()],
      }).expect(400);
      expect(fieldsOf(res.body)).toContain('return');
    });

    it('is for registered users only: 401 signed out, 403 for an admin', async () => {
      await hold(null, { outbound: small, passengers: [adult()] }).expect(401);
      await http()
        .post('/api/flight-bookings/hold')
        .set('x-dev-user', 'ADMIN')
        .send({ outbound: small, passengers: [adult()] })
        .expect(403);
    });
  });

  describe('GET /api/flight-bookings/:id (ACC-11)', () => {
    it('shows the booking to its owner and an admin, and is 404 for anyone else', async () => {
      const created = await hold(traveller, {
        outbound: small,
        passengers: [adult({ extraBags: 1, extraBagsWeightKg: 20 })],
      }).expect(201);
      const id = created.body.id as string;
      const mine = await http()
        .get(`/api/flight-bookings/${id}`)
        .set('Cookie', traveller.cookie)
        .expect(200);
      // FLT-19: the extra bags and their weight are read back from the stored booking.
      expect(mine.body.passengers[0]).toMatchObject({
        extraBags: 1,
        extraBagsWeightKg: 20,
      });
      await http()
        .get(`/api/flight-bookings/${id}`)
        .set('x-dev-user', 'ADMIN')
        .expect(200);
      const theirs = await http()
        .get(`/api/flight-bookings/${id}`)
        .set('Cookie', other.cookie)
        .expect(404);
      // The same answer as for an id that does not exist, so a stranger cannot tell it exists (BOLA-1).
      const unknown = await http()
        .get(`/api/flight-bookings/${new Types.ObjectId().toHexString()}`)
        .set('Cookie', other.cookie)
        .expect(404);
      expect(theirs.body.message).toBe(unknown.body.message);
      await http().get(`/api/flight-bookings/${id}`).expect(401);
    });
  });

  describe('hold expiry (FLT-22, GEN-11)', () => {
    it('expires holds past 10 minutes and releases their seats exactly once', async () => {
      const created = await hold(other, {
        outbound: small,
        passengers: [adult()],
      }).expect(201);
      const seats = await seatsLeft(small.flightId);
      const lifecycle = app.get(BookingLifecycleService);
      const justBefore = new Date(
        new Date(created.body.holdExpiresAt as string).getTime() - 1,
      );
      await lifecycle.expireFlightHolds(justBefore);
      expect((await bookings.findById(created.body.id).lean())?.status).toBe(
        BookingStatus.PendingPayment,
      );
      const after = new Date(Date.now() + HOLD_DURATION_MS + 60_000);
      await Promise.all([
        lifecycle.expireFlightHolds(after),
        lifecycle.expireFlightHolds(after),
      ]);
      expect((await bookings.findById(created.body.id).lean())?.status).toBe(
        BookingStatus.Expired,
      );
      // Every hold of this flight is now expired: all 5 seats are back, released once each.
      expect(await seatsLeft(small.flightId)).toBe(5);
      expect(seats).toBeLessThan(5);
    });

    it('frees the seats of an expired hold at the next hold, before the expiry job runs', async () => {
      const tight = await flight(
        'HQ400',
        'CDG',
        'HND',
        '2028-04-14T10:00',
        '2028-04-15T06:00',
        1,
      );
      const first = await hold(other, {
        outbound: tight,
        passengers: [adult()],
      }).expect(201);
      expect(await seatsLeft(tight.flightId)).toBe(0);
      // Sold out while the hold is live.
      await hold(traveller, { outbound: tight, passengers: [adult()] }).expect(
        409,
      );
      // The 10 minutes pass; the job has not run.
      await bookings.updateOne(
        { _id: first.body.id },
        { $set: { holdExpiresAt: new Date(Date.now() - 1000) } },
      );
      const second = await hold(traveller, {
        outbound: tight,
        passengers: [adult()],
      }).expect(201);
      expect((await bookings.findById(first.body.id).lean())?.status).toBe(
        BookingStatus.Expired,
      );
      expect(second.body.status).toBe(BookingStatus.PendingPayment);
      expect(await seatsLeft(tight.flightId)).toBe(0);
    });
  });

  describe('PayableBooking for flights (PAY-01 contract)', () => {
    it('confirms only an unexpired hold of its owner, once, with a reference', async () => {
      const created = await hold(traveller, {
        outbound: race,
        passengers: [adult()],
      }).expect(201);
      const payable = app.get<PayableBooking>(FLIGHT_PAYABLE_BOOKING);
      await expect(
        payable.getPayable(created.body.id, other.userId),
      ).rejects.toMatchObject({ status: 404 }); // no existence leak (ACC-11)
      const snap = await payable.getPayable(created.body.id, traveller.userId);
      expect(snap).toMatchObject({
        status: BookingStatus.PendingPayment,
        amountMinor: FARE,
        policiesAcceptedAt: null,
      });
      const paymentId = new Types.ObjectId().toHexString();
      await payable.markConfirmed(created.body.id, { paymentId });
      await payable.markConfirmed(created.body.id, { paymentId }); // a replayed webhook is a no-op
      const doc = await bookings.findById(created.body.id).lean();
      expect(doc).toMatchObject({ status: BookingStatus.Confirmed });
      expect(doc?.reference).toMatch(/^FL-[0-9A-HJKMNP-TV-Z]{8}$/);
      expect(doc?.confirmedAt).toBeInstanceOf(Date);
    });
  });

  describe('abuse and late payments', () => {
    it('allows at most 3 unpaid holds per user at a time (API6 sensitive business flow)', async () => {
      const greedy = await loginAs(app, Role.User);
      const one = (i: number) =>
        hold(greedy, {
          outbound: small,
          passengers: [adult({ documentNumber: `G${i}00000` })],
        });
      for (const i of [1, 2, 3]) await one(i).expect(201);
      const res = await one(4).expect(409);
      expect(res.body.message).toMatch(/3 flight bookings waiting for payment/);
      // Give the seats back for the tests below.
      await app
        .get(BookingLifecycleService)
        .expireFlightHolds(new Date(Date.now() + HOLD_DURATION_MS + 1000));
    });

    it('keeps the 3-hold cap under concurrency: 6 parallel holds by one account give exactly 3', async () => {
      const burst = await loginAs(app, Role.User);
      const results = await Promise.all(
        [1, 2, 3, 4, 5, 6].map((i) =>
          hold(burst, {
            outbound: small,
            passengers: [adult({ firstName: `B${i}` })],
          }),
        ),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(3);
      expect(results.filter((r) => r.status === 409)).toHaveLength(3);
      await app
        .get(BookingLifecycleService)
        .expireFlightHolds(new Date(Date.now() + HOLD_DURATION_MS + 1000));
    });

    it('a confirmation that arrives after the hold expired is refused, and confirmed seats are never released', async () => {
      const late = await hold(traveller, {
        outbound: small,
        passengers: [adult()],
      }).expect(201);
      const paid = await hold(traveller, {
        outbound: small,
        passengers: [adult({ firstName: 'Paid' })],
      }).expect(201);
      const payable = app.get<PayableBooking>(FLIGHT_PAYABLE_BOOKING);
      await payable.markConfirmed(paid.body.id, {
        paymentId: new Types.ObjectId().toHexString(),
      });
      const seats = await seatsLeft(small.flightId);
      await app
        .get(BookingLifecycleService)
        .expireFlightHolds(new Date(Date.now() + HOLD_DURATION_MS + 1000));
      // Only the unpaid hold's seat comes back.
      expect(await seatsLeft(small.flightId)).toBe(seats + 1);
      await expect(
        payable.markConfirmed(late.body.id, {
          paymentId: new Types.ObjectId().toHexString(),
        }),
      ).rejects.toMatchObject({ code: 'HOLD_EXPIRED' });
    });
  });

  describe('concurrency (TRVL-144)', () => {
    it('20 parallel one-seat holds for the last 4 seats of a 5-seat cabin: exactly 4 succeed and seats never go negative', async () => {
      const users = await Promise.all(
        Array.from({ length: 20 }, () => loginAs(app, Role.User)),
      );
      const results = await Promise.all(
        users.map((u) => hold(u, { outbound: race, passengers: [adult()] })),
      );
      const statuses = results.map((r) => r.status).sort();
      expect(statuses.filter((s) => s === 201)).toHaveLength(4); // 1 seat went to the PAY-01 test
      expect(statuses.filter((s) => s === 409)).toHaveLength(16);
      expect(await seatsLeft(race.flightId)).toBe(0);
      expect(
        await bookings.countDocuments({
          'segments.flightId': new Types.ObjectId(race.flightId),
        }),
      ).toBe(5);
    });

    it('FLT-11: search no longer offers a cabin whose seats are all held or booked', async () => {
      const res = await http()
        .get('/api/flights/search')
        .query({
          from: 'CDG',
          to: 'HND',
          departureDate: '2028-04-12',
          adults: 1,
        })
        .expect(200);
      expect(
        res.body.items.map((r: { flightId: string }) => r.flightId),
      ).not.toContain(race.flightId);
    });
  });
});
