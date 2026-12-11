import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

/**
 * FLT-28 (bonus): seat selection. Own airline code (ZY) and travel date (2031-03-15) so other suites
 * sharing the database are unaffected.
 */
describe('Seat selection (e2e): FLT-28', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  let alice: LoggedIn;
  let bob: LoggedIn;
  let leg: { flightId: string; cabinId: string };
  let aliceBooking: string;
  let bobBooking: string;
  let doc = 0;

  const hold = async (who: LoggedIn) =>
    (
      await http()
        .post('/api/flight-bookings/hold')
        .set('Cookie', who.cookie)
        .send({
          outbound: leg,
          passengers: [
            {
              type: 'ADULT',
              firstName: 'Sam',
              lastName: 'Seat',
              dateOfBirth: '1990-05-01',
              documentNumber: `ZY${Date.now()}${++doc}`,
            },
          ],
        })
        .expect(201)
    ).body.id as string;
  const pick = (who: LoggedIn, booking: string, seat: string) =>
    http()
      .patch(`/api/flight-bookings/${booking}/seat`)
      .set('Cookie', who.cookie)
      .send({ segmentIndex: 0, passengerIndex: 0, seat });

  beforeAll(async () => {
    app = await createTestApp();
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    alice = await loginAs(app, Role.User);
    bob = await loginAs(app, Role.User);
    const airline = await http()
      .post('/api/airlines')
      .set('x-dev-user', 'ADMIN')
      .send({ name: 'Seat Air', code: 'ZY' })
      .expect(201);
    const mod = `AIRLINE_MODERATOR:${new Types.ObjectId().toHexString()}:${airline.body.id as string}`;
    const flight = await http()
      .post('/api/flights')
      .set('x-dev-user', mod)
      .send({
        flightNumber: 'ZY100',
        from: 'CAI',
        to: 'DXB',
        departureLocal: '2031-03-15T10:00',
        arrivalLocal: '2031-03-15T14:15',
      })
      .expect(201);
    const cabin = await http()
      .post(`/api/flights/${flight.body.id}/cabins`)
      .set('x-dev-user', mod)
      .send({
        class: 'ECONOMY',
        totalSeats: 12,
        priceMinor: 70_000,
        freeBags: 1,
        maxKgPerBag: 23,
      })
      .expect(201);
    leg = {
      flightId: flight.body.id as string,
      cabinId: (cabin.body.cabins as { id: string }[])[0].id,
    };
    aliceBooking = await hold(alice);
    bobBooking = await hold(bob);
  });

  afterAll(async () => {
    await app.close();
  });

  it('FLT-28 shows the seat map, takes a seat once and tells the other traveller 409 SEAT_TAKEN', async () => {
    const map = await http()
      .get(`/api/flight-bookings/${aliceBooking}/seats`)
      .set('Cookie', alice.cookie)
      .expect(200);
    expect(map.body).toMatchObject({ totalSeats: 12, taken: [], mine: [] });
    expect((map.body as { available: string[] }).available).toHaveLength(12);

    const first = await pick(alice, aliceBooking, '1a').expect(200);
    expect(first.body).toMatchObject({
      mine: [{ passengerIndex: 0, seat: '1A' }],
    });

    const clash = await pick(bob, bobBooking, '1A').expect(409);
    expect((clash.body as { code: string }).code).toBe('SEAT_TAKEN');
    const bobMap = await http()
      .get(`/api/flight-bookings/${bobBooking}/seats`)
      .set('Cookie', bob.cookie)
      .expect(200);
    expect((bobMap.body as { taken: string[] }).taken).toEqual(['1A']);
    await pick(bob, bobBooking, '1B').expect(200);
  });

  it('FLT-28 never gives one seat to two bookings under simultaneous requests', async () => {
    const results = await Promise.all([
      pick(alice, aliceBooking, '2C'),
      pick(bob, bobBooking, '2C'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('FLT-28 validates the seat, hides other accounts bookings and needs a login', async () => {
    await pick(alice, aliceBooking, '9Z').expect(400);
    await pick(alice, aliceBooking, '9A').expect(400);
    await pick(bob, aliceBooking, '3A').expect(404);
    await http()
      .get(`/api/flight-bookings/${aliceBooking}/seats`)
      .set('Cookie', bob.cookie)
      .expect(404);
    await http().get(`/api/flight-bookings/${aliceBooking}/seats`).expect(401);
  });
});
