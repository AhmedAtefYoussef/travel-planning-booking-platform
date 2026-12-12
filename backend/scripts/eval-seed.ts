/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access -- operational script over untyped JSON responses and documents */
/**
 * Final evaluation seed (docs/evaluation/seed.md): builds every row of the "Final Evaluation seed data"
 * Seed List through the running API, with real Stripe test payments.
 *
 * Usage (from backend/), after `npm run eval:reset -- --yes`, `npm run seed` and `npm run eval:media`:
 *   npm run seed:eval -- --date 2026-12-12          full seed; D = the evaluation date (default: today)
 *   npm run seed:eval -- --date 2026-12-12 --reapply  only the rows that expire (U4 lock, S1, HOLD-F5)
 *   npm run seed:eval -- --only flights,hotels      run named steps again (see STEPS)
 * Needs the API running locally with RATE_LIMIT_ENABLED=false and UPLOAD_STORAGE=mongo (so uploaded
 * images are served by the deployed API too), and `stripe listen --forward-to
 * localhost:3000/api/payments/webhook` running. Passwords: EVAL_PASSWORD in backend/.env (every seeded
 * account); the admin is the one of `npm run seed`.
 *
 * Two rows of the workbook name Luxor (city) and LXR (airport), which are not in the official reference
 * datasets ("no invented cities/airports"): Dubai (DXB) stands in for them.
 */
import { existsSync } from 'node:fs';
import { ObjectId } from 'mongodb';
import {
  ApiError,
  Client,
  Dates,
  State,
  idOf,
  openDb,
  payForBooking,
  requireEnv,
  until,
  type Json,
} from './eval-lib';

if (existsSync('.env')) process.loadEnvFile('.env');

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : (args[i + 1] ?? 'true');
};
const D = new Dates(
  flag('date') && flag('date') !== 'true'
    ? (flag('date') as string)
    : new Date().toISOString().slice(0, 10),
);
const state = new State();
const PW = requireEnv('EVAL_PASSWORD');
const TEMP_PW = `${PW}x1`;
const MAIL = 'eval.example.com';

const clients = new Map<string, Client>();
export const email = (key: string): string => `${key}@${MAIL}`;

async function as(key: string): Promise<Client> {
  let c = clients.get(key);
  if (!c) {
    c = new Client(key);
    if (key === 'admin')
      await c.login(
        requireEnv('ADMIN_SEED_EMAIL'),
        requireEnv('ADMIN_SEED_PASSWORD'),
      );
    else await c.login(email(key), PW);
    clients.set(key, c);
  }
  return c;
}

const log = (msg: string): void => console.log(`  ${msg}`);

// ---------------------------------------------------------------- accounts

const TRAVELERS: Array<[string, string]> = [
  ['u1', 'Nour Hassan (U1, main traveler)'],
  ['u2', 'Omar Fathy (U2, second traveler)'],
  ['u3', 'Salma Adel (U3, suspended)'],
  ['u4', 'Karim Said (U4, locked)'],
  ['u5', 'Dina Mostafa (U5, disposable)'],
  ['u6', 'Youssef Ali (U6, for suspension)'],
  ['u7', 'Hana Ibrahim (U7, for admin reset)'],
  ...Array.from({ length: 11 }, (_, i): [string, string] => {
    const n = String(i + 1).padStart(2, '0');
    return [`t${n}`, `Traveler ${n} (reviews and blog)`];
  }),
];

async function accounts(): Promise<void> {
  const anon = new Client('anon');
  for (const [key, name] of TRAVELERS) {
    await anon.post('/auth/register', {
      name,
      email: email(key),
      password: PW,
      acceptTerms: true,
    });
    log(`registered ${key}`);
  }
}

// -------------------------------------------------------------- providers

const AIRLINES = [
  {
    key: 'al1',
    name: 'Nile Wings',
    code: 'NW',
    mod: 'm1',
    modName: 'Mariam Nabil (M1, airline moderator)',
  },
  {
    key: 'al2',
    name: 'Sahara Air',
    code: 'SH',
    mod: 'm2',
    modName: 'Tarek Younes (M2, airline moderator)',
  },
  {
    key: 'al4',
    name: 'Delta Jet',
    code: 'DJ',
    mod: 'm5',
    modName: 'Laila Hamed (M5, airline moderator)',
  },
];
const HOTELS = [
  {
    key: 'h1',
    name: 'Nile Grand Hotel',
    address: '1 Corniche El Nil, Cairo',
    cityId: 'cairo',
    stars: 5,
    amenities: ['WiFi', 'Pool', 'Breakfast', 'Gym', 'Airport shuttle'],
    description:
      'Five-star riverside hotel in central Cairo with a rooftop pool and Nile views.',
    mod: 'm3',
    modName: 'Rania Samir (M3, hotel moderator)',
  },
  {
    key: 'h2',
    name: 'Pyramids Budget Inn',
    address: '25 Pyramids Road, Giza, Cairo',
    cityId: 'cairo',
    stars: 3,
    amenities: ['WiFi', 'Breakfast'],
    description: 'Simple, clean rooms near the Giza plateau. No reviews yet.',
    mod: 'm4',
    modName: 'Adel Gamal (M4, hotel moderator)',
  },
  {
    key: 'h4',
    name: 'Marina Skyline Suites',
    address: '8 Marina Walk, Dubai',
    cityId: 'dubai',
    stars: 4,
    amenities: ['WiFi', 'Pool', 'Parking'],
    description:
      'Apartment-style suites on Dubai Marina (stands in for the Luxor hotel H4).',
    mod: 'm6',
    modName: 'Sherif Anwar (M6, hotel moderator for H4)',
  },
];
const TIERS = [
  { daysBefore: 7, refundPercent: 100 },
  { daysBefore: 3, refundPercent: 50 },
  { daysBefore: 1, refundPercent: 20 },
];

async function changeTemp(key: string): Promise<void> {
  const c = new Client(key);
  await c.login(email(key), TEMP_PW);
  await c.patch('/auth/change-password', {
    currentPassword: TEMP_PW,
    newPassword: PW,
  });
}

async function providers(): Promise<void> {
  const admin = await as('admin');
  for (const a of AIRLINES) {
    const airline = await admin.post('/airlines', {
      name: a.name,
      code: a.code,
    });
    state.set(a.key, idOf(airline));
    const mod = await admin.post('/admin/moderators', {
      name: a.modName,
      email: email(a.mod),
      role: 'AIRLINE_MODERATOR',
      providerId: idOf(airline),
      temporaryPassword: TEMP_PW,
    });
    state.set(a.mod, idOf(mod));
    await changeTemp(a.mod);
    log(`airline ${a.name} + ${a.mod}`);
  }
  for (const h of HOTELS) {
    const hotel = await admin.post('/hotels', {
      name: h.name,
      address: h.address,
      cityId: h.cityId,
      description: h.description,
      starClass: h.stars,
      amenities: h.amenities,
    });
    state.set(h.key, idOf(hotel));
    const mod = await admin.post('/admin/moderators', {
      name: h.modName,
      email: email(h.mod),
      role: 'HOTEL_MODERATOR',
      providerId: idOf(hotel),
      temporaryPassword: TEMP_PW,
    });
    state.set(h.mod, idOf(mod));
    await changeTemp(h.mod);
    log(`hotel ${h.name} + ${h.mod}`);
  }
}

// ---------------------------------------------------------------- flights

interface FlightSpec {
  key: string;
  airline: 'al1' | 'al2' | 'al4';
  number: string;
  from: string;
  to: string;
  day: number;
  dep: string;
  arr: string;
  economy: { seats: number; price: number };
  business?: { seats: number; price: number };
}
// Prices in EGP (the platform currency); priceMinor = piastres.
const FLIGHTS: FlightSpec[] = [
  {
    key: 'f1',
    airline: 'al1',
    number: 'NW101',
    from: 'CAI',
    to: 'DXB',
    day: 5,
    dep: '09:00',
    arr: '13:30',
    economy: { seats: 40, price: 1000 },
    business: { seats: 10, price: 2000 },
  },
  {
    key: 'f2',
    airline: 'al1',
    number: 'NW102',
    from: 'DXB',
    to: 'CAI',
    day: 9,
    dep: '15:00',
    arr: '17:30',
    economy: { seats: 40, price: 1000 },
    business: { seats: 10, price: 2000 },
  },
  {
    key: 'f3',
    airline: 'al1',
    number: 'NW301',
    from: 'CAI',
    to: 'LHR',
    day: 6,
    dep: '07:30',
    arr: '11:45',
    economy: { seats: 1, price: 1500 },
  },
  {
    key: 'f4',
    airline: 'al1',
    number: 'NW401',
    from: 'CAI',
    to: 'CDG',
    day: 5,
    dep: '10:00',
    arr: '14:30',
    economy: { seats: 30, price: 1000 },
    business: { seats: 6, price: 2500 },
  },
  {
    key: 'f5',
    airline: 'al1',
    number: 'NW501',
    from: 'CAI',
    to: 'RUH',
    day: 7,
    dep: '12:00',
    arr: '15:00',
    economy: { seats: 30, price: 1000 },
  },
  {
    key: 'f6',
    airline: 'al1',
    number: 'NW601',
    from: 'CAI',
    to: 'FRA',
    day: 8,
    dep: '13:00',
    arr: '17:00',
    economy: { seats: 30, price: 1000 },
  },
  {
    key: 'f7',
    airline: 'al1',
    number: 'NW701',
    from: 'CAI',
    to: 'HND',
    day: 12,
    dep: '23:30',
    arr: '19:45',
    economy: { seats: 30, price: 1000 },
  },
  {
    key: 'f8',
    airline: 'al2',
    number: 'SH801',
    from: 'DXB',
    to: 'LHR',
    day: 6,
    dep: '08:00',
    arr: '12:30',
    economy: { seats: 30, price: 1000 },
  },
  {
    key: 'f9',
    airline: 'al4',
    number: 'DJ901',
    from: 'CAI',
    to: 'RUH',
    day: 6,
    dep: '16:00',
    arr: '19:00',
    economy: { seats: 30, price: 1000 },
  },
  {
    key: 'f10',
    airline: 'al2',
    number: 'SH1001',
    from: 'DXB',
    to: 'CAI',
    day: 5,
    dep: '09:30',
    arr: '12:00',
    economy: { seats: 30, price: 1000 },
  },
  {
    key: 'f11',
    airline: 'al2',
    number: 'SH1101',
    from: 'CAI',
    to: 'DXB',
    day: 8,
    dep: '09:30',
    arr: '14:00',
    economy: { seats: 30, price: 1000 },
  },
];
const MODERATOR_OF = { al1: 'm1', al2: 'm2', al4: 'm5' } as const;

async function airlineConfig(): Promise<void> {
  for (const a of AIRLINES) {
    const mod = await as(MODERATOR_OF[a.key as 'al1']);
    const id = state.id(a.key);
    await mod.put(`/airlines/${id}/cancellation-policy`, { tiers: TIERS });
    await mod.put(`/airlines/${id}/baggage-policy`, {
      pricePerBagMinor: 20000,
      maxExtraBagsPerPassenger: 2,
    });
    if (a.key === 'al1')
      await mod.call('PUT', `/airlines/${id}/logo`, {
        files: [{ field: 'logo', file: 'airline-logo.png' }],
      });
    log(`policies for ${a.name}`);
  }
}

async function flights(): Promise<void> {
  for (const f of FLIGHTS) {
    const mod = await as(MODERATOR_OF[f.airline]);
    // A flight that lands the next day (CAI -> HND) gets +1 on the arrival date.
    const arrDay = f.arr < f.dep || f.key === 'f7' ? f.day + 1 : f.day;
    const flight = await mod.post('/flights', {
      flightNumber: f.number,
      from: f.from,
      to: f.to,
      departureLocal: D.at(f.day, f.dep),
      arrivalLocal: D.at(arrDay, f.arr),
    });
    const id = idOf(flight);
    state.set(f.key, id);
    const eco = await mod.post(`/flights/${id}/cabins`, {
      class: 'ECONOMY',
      totalSeats: f.economy.seats,
      priceMinor: f.economy.price * 100,
      freeBags: 1,
      maxKgPerBag: 23,
    });
    state.set(`${f.key}.eco`, idOf(findCabin(eco, 'ECONOMY') ?? eco));
    if (f.business) {
      const bus = await mod.post(`/flights/${id}/cabins`, {
        class: 'BUSINESS',
        totalSeats: f.business.seats,
        priceMinor: f.business.price * 100,
        freeBags: 2,
        maxKgPerBag: 32,
      });
      state.set(`${f.key}.bus`, idOf(findCabin(bus, 'BUSINESS') ?? bus));
    }
    log(`flight ${f.number} ${f.from}-${f.to} D+${f.day}`);
  }
}

function findCabin(flight: Json, cls: string): Json | undefined {
  return (flight.cabins as Json[] | undefined)?.find((c) => c.class === cls);
}

// ----------------------------------------------------------------- hotels

const ROOMS: Array<{
  key: string;
  number: string;
  type: string;
  price: number;
}> = [
  { key: 'r1', number: '101', type: 'Double', price: 1000 },
  { key: 'r2', number: '102', type: 'Double', price: 1500 },
  { key: 'r3', number: '103', type: 'Double', price: 1200 },
  { key: 'r4', number: '104', type: 'Double', price: 1100 },
  { key: 'r5', number: '105', type: 'Double', price: 1000 },
  { key: 'r6', number: '106', type: 'Suite', price: 2000 },
  { key: 'r7', number: '107', type: 'Suite', price: 2000 },
  { key: 'r8', number: '108', type: 'Standard', price: 900 },
];

async function hotels(): Promise<void> {
  const photos = ['image-1.jpg', 'image-2.jpg', 'image-3.jpg'];
  for (const h of HOTELS) {
    const mod = await as(h.mod);
    const id = state.id(h.key);
    await mod.put(`/hotels/${id}/policies`, {
      checkInTime: '14:00',
      checkOutTime: '12:00',
      cancellationTiers: TIERS,
    });
    if (h.key === 'h1') {
      await mod.call('POST', `/hotels/${id}/images`, {
        files: photos.map((file) => ({ field: 'images', file })),
      });
    }
  }
  const h1 = state.id('h1');
  const m3 = await as('m3');
  for (const r of ROOMS) {
    const room = await m3.post(`/hotels/${h1}/rooms`, {
      number: r.number,
      type: r.type,
      beds: 2,
      maxOccupancy: 2,
      priceMinor: r.price * 100,
    });
    state.set(r.key, idOf(room));
    await m3.post(`/hotels/${h1}/rooms/${idOf(room)}/availability`, {
      ranges: [{ from: D.plus(1), to: D.plus(30) }],
    });
  }
  // R5: blocked for D+5 .. D+8.
  await m3.post(`/hotels/${h1}/rooms/${state.id('r5')}/blocks`, {
    ranges: [{ from: D.plus(5), to: D.plus(8) }],
  });
  log('H1 with rooms R1-R8');

  const h2 = state.id('h2');
  const m4 = await as('m4');
  for (const [i, number] of ['201', '202'].entries()) {
    const room = await m4.post(`/hotels/${h2}/rooms`, {
      number,
      type: 'Double',
      beds: 2,
      maxOccupancy: 2,
      priceMinor: 80000,
    });
    state.set(`h2r${i + 1}`, idOf(room));
    await m4.post(`/hotels/${h2}/rooms/${idOf(room)}/availability`, {
      ranges: [{ from: D.plus(1), to: D.plus(30) }],
    });
  }
  const h4 = state.id('h4');
  const m6 = await as('m6');
  for (const [i, number] of ['301', '302'].entries()) {
    const room = await m6.post(`/hotels/${h4}/rooms`, {
      number,
      type: 'Suite',
      beds: 2,
      maxOccupancy: 2,
      priceMinor: 150000,
    });
    state.set(`h4r${i + 1}`, idOf(room));
    await m6.post(`/hotels/${h4}/rooms/${idOf(room)}/availability`, {
      ranges: [{ from: D.plus(6), to: D.plus(10) }],
    });
  }
  log('H2 and H4 with rooms');
}

// --------------------------------------------------------------- bookings

function passenger(first: string, last: string, doc: string): Json {
  return {
    type: 'ADULT',
    firstName: first,
    lastName: last,
    dateOfBirth: '1992-04-12',
    documentNumber: doc,
  };
}

async function holdFlight(
  who: Client,
  flightKey: string,
  cabin: 'eco' | 'bus',
  pax: Json,
): Promise<Json> {
  return who.post('/flight-bookings/hold', {
    outbound: {
      flightId: state.id(flightKey),
      cabinId: state.id(`${flightKey}.${cabin}`),
    },
    passengers: [pax],
  });
}

async function flightBookings(): Promise<void> {
  const u1 = await as('u1');
  const u2 = await as('u2');
  const u6 = await as('u6');
  const make = async (
    key: string,
    who: Client,
    flight: string,
    pax: Json,
  ): Promise<void> => {
    const held = await holdFlight(who, flight, 'eco', pax);
    await payForBooking(who, 'flight', idOf(held));
    state.set(key, idOf(held));
    log(`${key} confirmed on ${flight}`);
  };
  await make('fb1', u1, 'f4', passenger('Nour', 'Hassan', 'P1000001'));
  await make('fb3', u2, 'f4', passenger('Omar', 'Fathy', 'P2000003'));
  await make('fb5', u2, 'f5', passenger('Omar', 'Fathy', 'P2000005'));
  await make('fb4', u6, 'f9', passenger('Youssef', 'Ali', 'P6000004'));
  await make('fb6', u1, 'f6', passenger('Nour', 'Hassan', 'P1000006'));
  // FB2: U1 booked and cancelled (a real Stripe refund appears in the dashboard: STR).
  const held = await holdFlight(
    u1,
    'f2',
    'eco',
    passenger('Nour', 'Hassan', 'P1000002'),
  );
  await payForBooking(u1, 'flight', idOf(held));
  await u1.post(`/flight-bookings/${idOf(held)}/cancel`);
  await until('FB2 to be CANCELLED', async () =>
    (await u1.get(`/flight-bookings/${idOf(held)}`)).status === 'CANCELLED'
      ? true
      : undefined,
  );
  state.set('fb2', idOf(held));
  log('FB2 cancelled with a refund');
  // FB7: U2's hold on F1, paid-for PaymentIntent created, then left to expire (backdated below).
  const exp = await holdFlight(
    u2,
    'f1',
    'eco',
    passenger('Omar', 'Fathy', 'P2000007'),
  );
  const policies = await u2.get(`/bookings/flight/${idOf(exp)}/policies`);
  await u2.post(`/bookings/flight/${idOf(exp)}/accept-policies`, {
    accepted: true,
    version: policies.version,
  });
  await u2.post('/payments', { bookingType: 'FLIGHT', bookingId: idOf(exp) });
  state.set('fb7', idOf(exp));
}

async function hotelBookings(): Promise<void> {
  const h1 = state.id('h1');
  const u1 = await as('u1');
  const u2 = await as('u2');
  const book = async (
    who: Client,
    room: string,
    from: number,
    to: number,
    pay = true,
  ): Promise<string> => {
    const held = await who.post('/hotel-bookings', {
      hotelId: h1,
      checkIn: D.plus(from),
      checkOut: D.plus(to),
      rooms: [{ roomId: state.id(room), adults: 2 }],
    });
    if (pay) await payForBooking(who, 'hotel', idOf(held));
    return idOf(held);
  };
  state.set('hb1', await book(u1, 'r7', 11, 12)); // moved into the past below
  state.set('hb2', await book(u1, 'r1', 20, 22));
  state.set('hb3', await book(u2, 'r3', 14, 15, false)); // left to expire (backdated below)
  state.set('hb4', await book(u2, 'r8', 5, 6));
  state.set('hb5', await book(u2, 'r4', 6, 7));
  const hb6 = await book(u1, 'r3', 10, 11);
  await u1.post(`/hotel-bookings/${hb6}/cancel`);
  await until('HB6 to be CANCELLED', async () =>
    (await u1.get(`/hotel-bookings/${hb6}`)).status === 'CANCELLED'
      ? true
      : undefined,
  );
  state.set('hb6', hb6);
  log('hotel reservations HB1-HB6');
}

// ----------------------------------------------------- past states (jobs)

async function backdate(): Promise<void> {
  const { db, close } = await openDb();
  try {
    const oid = (k: string): ObjectId => new ObjectId(state.id(k));
    const past = (n: number): Date => new Date(`${D.plus(n)}T10:00:00Z`);

    // F6 departed 3 days before D; FB6 (U1) becomes a past booking.
    await db.collection('flights').updateOne(
      { _id: oid('f6') },
      {
        $set: {
          departureUtc: past(-3),
          arrivalUtc: new Date(past(-3).getTime() + 4 * 3_600_000),
          departureLocalDate: D.plus(-3),
        },
      },
    );
    await db.collection('flight_bookings').updateOne(
      { _id: oid('fb6') },
      {
        $set: {
          startsAt: past(-3),
          endsAt: new Date(past(-3).getTime() + 4 * 3_600_000),
          'segments.0.departureUtc': past(-3),
          'segments.0.arrivalUtc': new Date(past(-3).getTime() + 4 * 3_600_000),
        },
      },
    );
    // Holds older than 10 minutes: FB7 and HB3 expire, releasing seats and rooms.
    const old = new Date(Date.now() - 30 * 60_000);
    await db.collection('flight_bookings').updateOne(
      { _id: oid('fb7') },
      {
        $set: {
          holdExpiresAt: old,
          createdAt: new Date(old.getTime() - 600_000),
        },
      },
    );
    await db.collection('hotel_reservations').updateOne(
      { _id: oid('hb3') },
      {
        $set: {
          holdExpiresAt: old,
          createdAt: new Date(old.getTime() - 600_000),
        },
      },
    );
    log(
      'backdated F6/FB6 and the FB7/HB3 holds; the background jobs finish the transitions',
    );
  } finally {
    await close();
  }
}

/** Moves a paid reservation into the past (check-out before D) so the lifecycle job completes it. */
async function moveStayToPast(
  reservationId: string,
  checkIn: string,
  checkOut: string,
): Promise<void> {
  const { db, close } = await openDb();
  try {
    const oid = new ObjectId(reservationId);
    const nights: string[] = [];
    for (
      let t = new Date(`${checkIn}T00:00:00Z`);
      t < new Date(`${checkOut}T00:00:00Z`);
      t.setUTCDate(t.getUTCDate() + 1)
    ) {
      nights.push(t.toISOString().slice(0, 10));
    }
    const reservation = await db
      .collection('hotel_reservations')
      .findOne({ _id: oid });
    if (!reservation) throw new Error(`Reservation ${reservationId} not found`);
    const oldNights = await db
      .collection('room_nights')
      .find({ reservationId: oid })
      .sort({ date: 1 })
      .toArray();
    for (const [i, n] of oldNights.entries()) {
      await db
        .collection('room_nights')
        .updateOne(
          { _id: n._id },
          { $set: { date: nights[i % nights.length] } },
        );
    }
    await db.collection('hotel_reservations').updateOne(
      { _id: oid },
      {
        $set: {
          checkIn,
          checkOut,
          startsAt: new Date(`${checkIn}T12:00:00Z`),
          endsAt: new Date(`${checkOut}T10:00:00Z`),
        },
      },
    );
  } finally {
    await close();
  }
}

async function completedStays(): Promise<void> {
  const h1 = state.id('h1');
  // HB1: U1's completed stay, no review yet.
  await moveStayToPast(state.id('hb1'), D.plus(-9), D.plus(-8));
  // RV1: eleven completed stays on H1 by different guests (t01-t10 and U5), one night each on room R2.
  const guests = [
    'u5',
    ...Array.from(
      { length: 10 },
      (_, i) => `t${String(i + 1).padStart(2, '0')}`,
    ),
  ];
  for (const [i, key] of guests.entries()) {
    const who = await as(key);
    const held = await who.post('/hotel-bookings', {
      hotelId: h1,
      checkIn: D.plus(12 + i),
      checkOut: D.plus(13 + i),
      rooms: [{ roomId: state.id('r2'), adults: 2 }],
    });
    await payForBooking(who, 'hotel', idOf(held));
    state.set(`stay.${key}`, idOf(held));
    await moveStayToPast(idOf(held), D.plus(-40 + i * 3), D.plus(-39 + i * 3));
    log(`completed stay for ${key}`);
  }
}

async function reviews(): Promise<void> {
  const guests = [
    'u5',
    ...Array.from(
      { length: 10 },
      (_, i) => `t${String(i + 1).padStart(2, '0')}`,
    ),
  ];
  const texts = [
    'Spotless room and a lovely view of the Nile.',
    'Friendly staff, quick check-in and a great breakfast.',
    'Comfortable bed, quiet at night. Would stay again.',
    'Good location, a little noisy near the lobby.',
    'The pool is excellent and the gym is well kept.',
    'Great value for a five-star stay in Cairo.',
    'Room was ready early and the shuttle was on time.',
    'Breakfast variety could be better, the rest was perfect.',
    'Clean, modern, and the staff solved a small issue fast.',
    'Wonderful stay, the rooftop at sunset is a highlight.',
    'Excellent service from the front desk team.',
  ];
  for (const [i, key] of guests.entries()) {
    const who = await as(key);
    const id = state.id(`stay.${key}`);
    await until(
      `stay of ${key} to be COMPLETED`,
      async () =>
        (await who.get(`/hotel-bookings/${id}`)).status === 'COMPLETED'
          ? true
          : undefined,
      150_000,
      5000,
    );
    const review = await who.post(`/hotel-bookings/${id}/review`, {
      rating: 3 + (i % 3),
      text: texts[i],
    });
    state.set(`review.${key}`, idOf(review));
  }
  log(`${guests.length} reviews on H1`);
}

// ------------------------------------------------------------ itineraries

async function addDays(
  who: Client,
  itinerary: string,
  cities: string[],
  notes?: string[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const [i, cityId] of cities.entries()) {
    const day = await who.post(`/itineraries/${itinerary}/days`, {
      cityId,
      notes: notes?.[i],
    });
    // The response is the itinerary: the new day is its last one.
    const days = day.days as Json[];
    ids.push(idOf(days[days.length - 1]));
  }
  return ids;
}

async function itineraries(): Promise<void> {
  const u1 = await as('u1');
  const u2 = await as('u2');
  const u5 = await as('u5');
  const make = async (
    who: Client,
    key: string,
    title: string,
    countries: string[],
    start: number,
    visibility: 'PUBLIC' | 'PRIVATE',
  ): Promise<string> => {
    const it = await who.post('/itineraries', {
      title,
      countries,
      startDate: D.plus(start),
      visibility,
    });
    state.set(key, idOf(it));
    return idOf(it);
  };

  // I1: private, 4 days Cairo, Cairo, Dubai, Dubai (Luxor is not an official city), notes + activity per day.
  const i1 = await make(
    u1,
    'i1',
    'Cairo and Dubai long weekend',
    ['EG', 'AE'],
    5,
    'PRIVATE',
  );
  const d1 = await addDays(
    u1,
    i1,
    ['cairo', 'cairo', 'dubai', 'dubai'],
    [
      'Arrive and settle in',
      'Pyramids and museum day',
      'Fly to Dubai',
      'Marina and old town',
    ],
  );
  const acts1 = [
    'Giza Pyramids and Sphinx',
    'Egyptian Museum',
    'Burj Khalifa Observation Deck',
    'Dubai Marina walk',
  ];
  for (const [i, dayId] of d1.entries()) {
    await u1.post(`/itineraries/${i1}/days/${dayId}/activities`, {
      name: acts1[i],
      description: `Planned visit: ${acts1[i]}.`,
      time: '10:00',
    });
  }

  // I2: public "Nile" itinerary, 5 days, activities with images, budget and transport entries.
  const i2 = await make(
    u1,
    'i2',
    'A week along the Nile',
    ['EG', 'AE'],
    15,
    'PUBLIC',
  );
  const d2 = await addDays(
    u1,
    i2,
    ['cairo', 'cairo', 'cairo', 'dubai', 'dubai'],
    ['Corniche', 'Old Cairo', 'Giza', 'Fly to Dubai', 'Dubai creek'],
  );
  for (const [i, dayId] of d2.entries()) {
    const act = await u1.post(`/itineraries/${i2}/days/${dayId}/activities`, {
      name: `Nile highlight ${i + 1}`,
      description: 'A relaxed day along the river.',
      time: '09:30',
      costMinor: 25000,
      currency: 'EGP',
    });
    await u1.call('POST', `/activities/${idOf(act)}/images`, {
      files: [{ field: 'images', file: `image-${(i % 6) + 1}.jpg` }],
    });
    await u1.post(`/itineraries/${i2}/days/${dayId}/budgets`, {
      category: 'FOOD',
      amountMinor: 30000,
      currency: 'EGP',
      note: 'Meals',
    });
  }
  await u1.post(`/itineraries/${i2}/transport-costs`, {
    dayId: d2[3],
    mode: 'FLIGHT',
    fromCityId: 'cairo',
    toCityId: 'dubai',
    amountMinor: 120000,
    currency: 'EGP',
  });

  // I3: a 60-day public itinerary by U1, cloned by U2 (I3c).
  const i3 = await make(u1, 'i3', 'Sixty days in Cairo', ['EG'], 40, 'PUBLIC');
  await addDays(
    u1,
    i3,
    Array.from({ length: 60 }, () => 'cairo'),
  );
  const clone = await u2.post(`/itineraries/${i3}/clone`);
  state.set('i3c', idOf(clone));

  // I4: private budget itinerary, all EGP, total exactly 4,500: food 500, accommodation 2,000, local
  // transport 300, one activity 700, intercity transport 1,000.
  const i4 = await make(
    u1,
    'i4',
    'Budget check: Cairo to Dubai',
    ['EG', 'AE'],
    25,
    'PRIVATE',
  );
  const d4 = await addDays(u1, i4, ['cairo', 'dubai']);
  await u1.post(`/itineraries/${i4}/days/${d4[0]}/budgets`, {
    category: 'FOOD',
    amountMinor: 50000,
    currency: 'EGP',
  });
  await u1.post(`/itineraries/${i4}/days/${d4[0]}/budgets`, {
    category: 'ACCOMMODATION',
    amountMinor: 200000,
    currency: 'EGP',
  });
  await u1.post(`/itineraries/${i4}/days/${d4[0]}/budgets`, {
    category: 'IN_CITY_TRANSPORT',
    amountMinor: 30000,
    currency: 'EGP',
  });
  await u1.post(`/itineraries/${i4}/days/${d4[0]}/activities`, {
    name: 'Nile dinner cruise',
    description: 'Evening cruise.',
    time: '19:00',
    costMinor: 70000,
    currency: 'EGP',
  });
  await u1.post(`/itineraries/${i4}/transport-costs`, {
    dayId: d4[1],
    mode: 'FLIGHT',
    fromCityId: 'cairo',
    toCityId: 'dubai',
    amountMinor: 100000,
    currency: 'EGP',
  });

  // I5: private, mixed currency: food 1,000 EGP and one activity of 50 USD.
  const i5 = await make(u1, 'i5', 'Mixed currencies', ['EG'], 30, 'PRIVATE');
  const d5 = await addDays(u1, i5, ['cairo']);
  await u1.post(`/itineraries/${i5}/days/${d5[0]}/budgets`, {
    category: 'FOOD',
    amountMinor: 100000,
    currency: 'EGP',
  });
  await u1.post(`/itineraries/${i5}/days/${d5[0]}/activities`, {
    name: 'Pyramids light show',
    description: 'Evening show.',
    time: '20:00',
    costMinor: 5000,
    currency: 'USD',
  });

  // I6 (U5, public) and I7 (U2, public).
  const i6 = await make(
    u5,
    'i6',
    'Dina weekend in Cairo',
    ['EG'],
    35,
    'PUBLIC',
  );
  await addDays(u5, i6, ['cairo', 'cairo']);
  const i7 = await make(u2, 'i7', 'Omar food trail', ['EG'], 36, 'PUBLIC');
  await addDays(u2, i7, ['cairo', 'cairo']);
  log('itineraries I1-I7');
}

// ------------------------------------------------------------------- blog

async function blog(): Promise<void> {
  const u1 = await as('u1');
  const u2 = await as('u2');
  const u5 = await as('u5');
  const u6 = await as('u6');
  const post = async (
    who: Client,
    key: string,
    title: string,
    body: string,
    tags: string[],
    status: 'DRAFT' | 'PUBLISHED',
  ): Promise<string> => {
    const p = await who.post('/posts', { title, body, tags, status });
    state.set(key, idOf(p));
    return idOf(p);
  };
  const p1 = await post(
    u1,
    'p1',
    'Planning my Cairo trip (draft)',
    'Notes on what to see in Cairo.',
    ['cairo', 'planning'],
    'DRAFT',
  );
  await u1.call('POST', `/posts/${p1}/images`, {
    files: [{ field: 'images', file: 'image-1.jpg' }],
  });
  const p2 = await post(
    u1,
    'p2',
    'Sailing the Nile at sunset',
    'A felucca ride on the Nile was the highlight of the trip. Worth every minute.',
    ['egypt', 'nile'],
    'PUBLISHED',
  );
  await u1.call('POST', `/posts/${p2}/images`, {
    files: [
      { field: 'images', file: 'image-2.jpg' },
      { field: 'images', file: 'image-3.jpg' },
    ],
  });
  await post(
    u2,
    'p3',
    'Street food in Cairo',
    'Koshari, ful and fresh juice: where to eat.',
    ['cairo', 'food'],
    'PUBLISHED',
  );
  const c1 = await u2.post(`/posts/${p2}/comments`, {
    body: 'Beautiful photos, thank you for sharing!',
  });
  state.set('c1', idOf(c1));
  await u2.post(`/posts/${p2}/like`);
  const c2 = await u5.post(`/posts/${p2}/comments`, {
    body: 'I want to do this ride too.',
  });
  state.set('c2', idOf(c2));

  // P4-P14: eleven "Luxor" posts by eleven different users, scores 1..9 (P6 counts C3), and 10 for both P13 and P14.
  const authors = Array.from(
    { length: 11 },
    (_, i) => `t${String(i + 1).padStart(2, '0')}`,
  );
  // P6 also gets the unreported comment C3 below, so its own score is one lower than its place in the series.
  const scores = [1, 2, 2, 4, 5, 6, 7, 8, 9, 10, 10];
  const fans = ['u1', 'u2', 'u5', 'u6', 'u7', ...authors];
  for (const [i, author] of authors.entries()) {
    const key = `p${i + 4}`;
    const who = await as(author);
    const id = await post(
      who,
      key,
      `A day in Luxor, part ${i + 1}`,
      `Notes from Luxor: temples, the west bank and the Nile at dusk (${i + 1}).`,
      ['luxor', 'travel'],
      'PUBLISHED',
    );
    const likes = Math.ceil(scores[i] / 2);
    const comments = scores[i] - likes;
    let used = 0;
    for (const fan of fans) {
      if (used >= likes) break;
      if (fan === author) continue;
      await (await as(fan)).post(`/posts/${id}/like`);
      used++;
    }
    for (let c = 0; c < comments; c++)
      await u1.post(`/posts/${id}/comments`, {
        body: `Great read, comment ${c + 1}.`,
      });
  }
  // P15 (U5, published), a post by U6, and the comment C3 on P6 (not reported: MOD1).
  await post(
    u5,
    'p15',
    'Weekend in Cairo',
    'Short notes from a weekend in Cairo.',
    ['cairo'],
    'PUBLISHED',
  );
  await post(
    u6,
    'p16',
    'My first trip abroad',
    'What I learned on my first flight.',
    ['travel'],
    'PUBLISHED',
  );
  const c3 = await u2.post(`/posts/${state.id('p6')}/comments`, {
    body: 'This comment is for direct moderation.',
  });
  state.set('c3', idOf(c3));
  log('posts P1-P16 with comments and likes');

  // P13 and P14 tie on score; P13 is older.
  const { db, close } = await openDb();
  try {
    const older = new Date(Date.now() - 3 * 86_400_000);
    await db
      .collection('posts')
      .updateOne(
        { _id: new ObjectId(state.id('p13')) },
        { $set: { createdAt: older, publishedAt: older } },
      );
  } finally {
    await close();
  }
}

// ------------------------------------------------------------ moderation

async function moderation(): Promise<void> {
  const reason = 'Evaluation report: please review this content.';
  const u2 = await as('u2');
  const u7 = await as('u7');
  const u1 = await as('u1');
  const u6 = await as('u6');
  await u2.post('/reports', {
    targetType: 'POST',
    targetId: state.id('p5'),
    reason,
  });
  await u7.post('/reports', {
    targetType: 'COMMENT',
    targetId: state.id('c2'),
    reason,
  });
  await u1.post('/reports', {
    targetType: 'REVIEW',
    targetId: state.id('review.u5'),
    reason,
  });
  await u6.post('/reports', {
    targetType: 'ITINERARY',
    targetId: state.id('i7'),
    reason,
  });
  log('REP1-REP4 reported');
}

// ------------------------------------------------- notifications (NOT1)

async function notifications(): Promise<void> {
  // A schedule change on F4 (U1 holds FB1 on it) gives U1 an unread "schedule changed" notification.
  const m1 = await as('m1');
  await m1.patch(`/flights/${state.id('f4')}`, {
    departureLocal: D.at(5, '10:30'),
    arrivalLocal: D.at(5, '15:00'),
  });
  log('F4 schedule moved by 30 minutes (notification for U1)');
}

// ------------------------------------------------------- admin accounts

async function suspensions(): Promise<void> {
  const admin = await as('admin');
  const { db, close } = await openDb();
  try {
    const user = await db.collection('users').findOne({ email: email('u3') });
    if (!user) throw new Error('U3 is not registered');
    await admin.patch(`/admin/accounts/${String(user._id)}/suspend`, {
      reason: 'Seeded: suspended traveler (U3)',
    });
    log('U3 suspended');
  } finally {
    await close();
  }
}

// ------------------------------------------------- rows that expire (re-apply)

async function reapply(): Promise<void> {
  const { db, close } = await openDb();
  try {
    // U4: five failed logins, locked for the next 15 minutes. A lock that already ran out is renewed
    // directly, because further failures on an unlocked account count from zero again.
    const anon = new Client('u4');
    for (let i = 0; i < 5; i++)
      await anon.raw('POST', '/auth/login', {
        body: { email: email('u4'), password: `Wrong-${i}-pass1` },
      });
    const now = new Date();
    await db.collection('users').updateOne(
      { email: email('u4') },
      {
        $set: {
          failedLoginCount: 5,
          lastLoginAttemptAt: now,
          lockedUntil: new Date(now.getTime() + 15 * 60_000),
        },
      },
    );
    log('U4 locked (5 failed logins; lasts 15 minutes)');

    // S1: an U2 session whose last authenticated request was 45 minutes ago.
    const s1 = new Client('s1');
    await s1.login(email('u2'), PW);
    const user = await db.collection('users').findOne({ email: email('u2') });
    const sessions = await db
      .collection('sessions')
      .find({ userId: user?._id })
      .sort({ createdAt: -1 })
      .limit(1)
      .toArray();
    if (sessions[0]) {
      await db
        .collection('sessions')
        .updateOne(
          { _id: sessions[0]._id },
          { $set: { lastActivityAt: new Date(Date.now() - 45 * 60_000) } },
        );
      state.set('s1.cookie', s1.cookieHeader());
      log(
        'S1 inactive session prepared (cookie saved in backend/.eval-state.json)',
      );
    }

    // HOLD-F5: a pending hold on F5 by U7 (expires after 10 minutes).
    const u7 = await as('u7');
    const held = await holdFlight(
      u7,
      'f5',
      'eco',
      passenger('Hana', 'Ibrahim', 'P7000005'),
    );
    state.set('holdf5', idOf(held));
    log('HOLD-F5 created (expires in 10 minutes)');
  } finally {
    await close();
  }
}

// -------------------------------------------------------------- the run

const STEPS: Array<[string, () => Promise<void>]> = [
  ['accounts', accounts],
  ['providers', providers],
  ['airline-config', airlineConfig],
  ['flights', flights],
  ['hotels', hotels],
  ['flight-bookings', flightBookings],
  ['hotel-bookings', hotelBookings],
  ['backdate', backdate],
  ['completed-stays', completedStays],
  ['reviews', reviews],
  ['itineraries', itineraries],
  ['blog', blog],
  ['moderation', moderation],
  ['notifications', notifications],
  ['suspensions', suspensions],
];

async function main(): Promise<void> {
  if (flag('reapply')) {
    await reapply();
    return;
  }
  const only = flag('only')?.split(',');
  if (!only && !flag('resume')) state.reset();
  console.log(
    `Seeding for D = ${D.d} against ${process.env.API_URL ?? 'http://localhost:3000'}`,
  );
  for (const [name, fn] of STEPS) {
    if (only && !only.includes(name)) continue;
    if (!only && state.data.done[name]) continue;
    console.log(`\n== ${name}`);
    await fn();
    state.data.done[name] = true;
    state.save();
  }
  if (!only) {
    console.log('\n== reapply');
    await reapply();
  }
  console.log('\nDone. Run `npm run eval:check` to verify every row.');
}

main().catch((error: unknown) => {
  if (error instanceof ApiError) console.error(`API error: ${error.message}`);
  else console.error(error);
  process.exit(1);
});
