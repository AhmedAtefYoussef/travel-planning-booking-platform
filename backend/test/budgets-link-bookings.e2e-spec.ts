import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { FX_RATES_CLIENT } from '../src/modules/currency/fx-rates.client';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

/**
 * ITN-27 (bonus): the owner links a confirmed flight booking or hotel reservation of their own to
 * an itinerary day; it becomes a budget row the summary counts, once per itinerary, with the
 * booking's amount kept read-only.
 */
describe('Linked bookings (e2e): ITN-27', () => {
  let app: INestApplication<App>;
  let connection: Connection;
  let owner: LoggedIn;
  let stranger: LoggedIn;
  const http = () => request(app.getHttpServer());

  /** A private two-day itinerary (Cairo, then Paris) of `who`. */
  const itinerary = async (who: LoggedIn) => {
    const id = new Types.ObjectId();
    const days = [new Types.ObjectId(), new Types.ObjectId()];
    await connection.collection('itineraries').insertOne({
      _id: id,
      ownerId: new Types.ObjectId(who.userId),
      title: 'Spring trip',
      countries: ['EG', 'FR'],
      startDate: '2027-03-01',
      visibility: 'PRIVATE',
      isHidden: false,
      days: [
        { _id: days[0], order: 1, cityId: 'cairo', notes: '' },
        { _id: days[1], order: 2, cityId: 'paris', notes: '' },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return {
      id: id.toHexString(),
      day1: days[0].toHexString(),
      day2: days[1].toHexString(),
    };
  };

  /** Only the fields ITN-27 reads: the booking flows (FLT/HTL) are tested elsewhere. */
  const flightBooking = async (who: LoggedIn, status = 'CONFIRMED') => {
    const id = new Types.ObjectId();
    await connection.collection('flight_bookings').insertOne({
      _id: id,
      userId: new Types.ObjectId(who.userId),
      status,
      reference: `FLT-${id.toHexString().slice(-6).toUpperCase()}`,
      totalMinor: 1250000,
      currency: 'EGP',
      segments: [{ from: 'CAI', to: 'CDG' }],
    });
    return id.toHexString();
  };
  const hotelReservation = async (who: LoggedIn, status = 'CONFIRMED') => {
    const id = new Types.ObjectId();
    await connection.collection('hotel_reservations').insertOne({
      _id: id,
      userId: new Types.ObjectId(who.userId),
      status,
      reference: `HTL-${id.toHexString().slice(-6).toUpperCase()}`,
      totalMinor: 36000,
      currency: 'EUR',
      hotelName: 'Seine View',
      checkIn: '2027-03-02',
      checkOut: '2027-03-05',
      nights: 3,
    });
    return id.toHexString();
  };

  beforeAll(async () => {
    const fx = {
      latest: jest.fn().mockRejectedValue(new Error('FX API not used here')),
    };
    app = await createTestApp([], [{ provide: FX_RATES_CLIENT, useValue: fx }]);
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    connection = app.get<Connection>(getConnectionToken());
    owner = await loginAs(app, Role.User);
    stranger = await loginAs(app, Role.User);
  });

  afterAll(async () => {
    await app.close();
  });

  it('links a confirmed flight as a FLIGHT transport cost and a hotel as an accommodation entry', async () => {
    const it = await itinerary(owner);
    const flightId = await flightBooking(owner);
    const flight = await http()
      .post(`/api/itineraries/${it.id}/bookings`)
      .set('Cookie', owner.cookie)
      .send({ type: 'FLIGHT', bookingId: flightId, dayId: it.day1 })
      .expect(201);
    expect(flight.body).toMatchObject({
      type: 'FLIGHT',
      bookingId: flightId,
      budgetEntry: null,
      transportCost: {
        dayId: it.day1,
        mode: 'FLIGHT',
        fromCityId: 'cairo',
        toCityId: 'paris',
        amountMinor: 1250000,
        currency: 'EGP',
        bookingId: flightId,
      },
    });

    const hotelId = await hotelReservation(owner);
    const hotel = await http()
      .post(`/api/itineraries/${it.id}/bookings`)
      .set('Cookie', owner.cookie)
      .send({ type: 'HOTEL', bookingId: hotelId, dayId: it.day2 })
      .expect(201);
    expect(hotel.body.budgetEntry).toMatchObject({
      dayId: it.day2,
      category: 'ACCOMMODATION',
      amountMinor: 36000,
      currency: 'EUR',
      note: 'Seine View, 3 nights (2027-03-02 to 2027-03-05)',
      bookingId: hotelId,
    });

    // Both rows show in the lists the budget page reads (ITN-14, ITN-16).
    const entries = await http()
      .get(`/api/itineraries/${it.id}/budgets`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(entries.body.items).toEqual([
      expect.objectContaining({ bookingId: hotelId }),
    ]);
    const costs = await http()
      .get(`/api/itineraries/${it.id}/transport-costs`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(costs.body.items).toEqual([
      expect.objectContaining({ bookingId: flightId }),
    ]);

    // Once per itinerary.
    const again = await http()
      .post(`/api/itineraries/${it.id}/bookings`)
      .set('Cookie', owner.cookie)
      .send({ type: 'HOTEL', bookingId: hotelId, dayId: it.day1 })
      .expect(409);
    expect(again.body.code).toBe('BOOKING_ALREADY_LINKED');

    // The amount is the booking's: read-only. The note can change; unlinking is deleting the row.
    const entryId = hotel.body.budgetEntry.id;
    const readOnly = await http()
      .patch(`/api/budgets/${entryId}`)
      .set('Cookie', owner.cookie)
      .send({ amountMinor: 1 })
      .expect(409);
    expect(readOnly.body.code).toBe('LINKED_BOOKING_READ_ONLY');
    await http()
      .patch(`/api/budgets/${entryId}`)
      .set('Cookie', owner.cookie)
      .send({ note: 'Corner room' })
      .expect(200);
    await http()
      .delete(`/api/budgets/${entryId}`)
      .set('Cookie', owner.cookie)
      .expect(204);
    await http()
      .post(`/api/itineraries/${it.id}/bookings`)
      .set('Cookie', owner.cookie)
      .send({ type: 'HOTEL', bookingId: hotelId, dayId: it.day1 })
      .expect(201);
  });

  it('refuses bookings that are not confirmed, not the caller’s, or for another itinerary', async () => {
    const it = await itinerary(owner);
    const link = (who: LoggedIn, body: object, itineraryId = it.id) =>
      http()
        .post(`/api/itineraries/${itineraryId}/bookings`)
        .set('Cookie', who.cookie)
        .send(body);

    const pending = await hotelReservation(owner, 'PENDING_PAYMENT');
    const notConfirmed = await link(owner, {
      type: 'HOTEL',
      bookingId: pending,
      dayId: it.day1,
    }).expect(409);
    expect(notConfirmed.body.code).toBe('BOOKING_NOT_CONFIRMED');

    // Someone else's booking, and the wrong type for an id, read as not found.
    const theirs = await flightBooking(stranger);
    await link(owner, {
      type: 'FLIGHT',
      bookingId: theirs,
      dayId: it.day1,
    }).expect(404);
    const mine = await flightBooking(owner);
    await link(owner, {
      type: 'HOTEL',
      bookingId: mine,
      dayId: it.day1,
    }).expect(404);

    // A stranger cannot link to the owner's itinerary.
    await link(stranger, {
      type: 'FLIGHT',
      bookingId: theirs,
      dayId: it.day1,
    }).expect(404);

    // A day of another itinerary, and a malformed body, are field errors.
    const other = await itinerary(owner);
    const wrongDay = await link(owner, {
      type: 'FLIGHT',
      bookingId: mine,
      dayId: other.day1,
    }).expect(400);
    expect(wrongDay.body.fieldErrors).toEqual([
      expect.objectContaining({ field: 'dayId' }),
    ]);
    await link(owner, { type: 'TRAIN', bookingId: 'x', dayId: it.day1 }).expect(
      400,
    );

    // Not signed in.
    await http()
      .post(`/api/itineraries/${it.id}/bookings`)
      .send({ type: 'FLIGHT', bookingId: mine, dayId: it.day1 })
      .expect(401);
  });

  it('counts a linked booking in the budget summary', async () => {
    await connection.collection('exchange_rates').deleteMany({});
    await connection.collection('exchange_rates').insertOne({
      base: 'USD',
      rateDate: new Date().toISOString().slice(0, 10),
      rates: { EGP: 50, EUR: 0.9 },
      fetchedAt: new Date(),
    });
    const it = await itinerary(owner);
    const hotelId = await hotelReservation(owner);
    await http()
      .post(`/api/itineraries/${it.id}/bookings`)
      .set('Cookie', owner.cookie)
      .send({ type: 'HOTEL', bookingId: hotelId, dayId: it.day2 })
      .expect(201);
    const summary = await http()
      .get(`/api/itineraries/${it.id}/budget-summary?currency=EUR`)
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(summary.body).toMatchObject({
      currency: 'EUR',
      totalMinor: 36000,
      byCategory: { ACCOMMODATION: 36000 },
    });
  });
});
