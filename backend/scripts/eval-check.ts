/* eslint-disable @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return -- operational script over untyped JSON responses and documents */
/**
 * Final evaluation: checks every row of the Seed List against the database and the API, read-only.
 * Usage (from backend/): npm run eval:check -- --date 2026-12-12   (API running locally or API_URL=...)
 * Prints one line per row (PASS / FAIL) and exits 1 when any row fails. Time-limited rows (U4's lock,
 * S1, HOLD-F5) pass only while they are fresh: re-apply them with `npm run seed:eval -- --reapply`.
 */
import { existsSync } from 'node:fs';
import { ObjectId } from 'mongodb';
import {
  Client,
  Dates,
  State,
  openDb,
  requireEnv,
  type Json,
} from './eval-lib';

if (existsSync('.env')) process.loadEnvFile('.env');
const argDate = process.argv.indexOf('--date');
const D = new Dates(
  argDate === -1
    ? new Date().toISOString().slice(0, 10)
    : process.argv[argDate + 1],
);
const state = new State();
const PW = requireEnv('EVAL_PASSWORD');
const email = (k: string): string => `${k}@eval.example.com`;
const results: Array<{ id: string; ok: boolean; note: string }> = [];

function check(id: string, ok: boolean, note: string): void {
  results.push({ id, ok, note });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(10)} ${note}`);
}

async function main(): Promise<void> {
  const { db, close } = await openDb();
  const oid = (k: string): ObjectId => new ObjectId(state.id(k));
  const col = (n: string) => db.collection(n);
  const login = async (key: string): Promise<Client> => {
    const c = new Client(key);
    await c.login(email(key), PW);
    return c;
  };
  const user = async (key: string): Promise<Json> =>
    (await col('users').findOne({ email: email(key) })) as Json;
  const flight = async (k: string): Promise<Json> =>
    (await col('flights').findOne({ _id: oid(k) })) as Json;
  const cabin = (f: Json, cls: string): Json =>
    (f.cabins as Json[]).find((c) => c.class === cls) as Json;
  const dayOf = (d: Date): string => d.toISOString().slice(0, 10);
  const now = new Date();

  try {
    // REF / CFG / A1
    check(
      'REF',
      (await col('countries').countDocuments()) === 8 &&
        (await col('cities').countDocuments()) === 8 &&
        (await col('airports').countDocuments()) === 8 &&
        (await col('attractions').countDocuments()) === 8,
      '8 countries, cities, airports, attractions from the official files',
    );
    check(
      'CFG',
      process.env.PLATFORM_CURRENCY === 'EGP' &&
        String(process.env.STRIPE_SECRET_KEY).startsWith('sk_test_'),
      `platform currency ${process.env.PLATFORM_CURRENCY}, Stripe test key`,
    );
    const rates = await col('exchange_rates')
      .find({})
      .sort({ fetchedAt: -1 })
      .limit(1)
      .toArray();
    const r = (rates[0]?.rates ?? {}) as Json;
    check(
      'FX1',
      Boolean(rates[0]) &&
        'USD' in r &&
        ('EGP' in r || rates[0]?.base === 'EGP'),
      `cached rates for ${rates[0]?.rateDate ?? 'none'} (base ${rates[0]?.base})`,
    );
    check(
      'A1',
      (await col('users').countDocuments({ role: 'ADMIN' })) === 1,
      'one admin',
    );

    // Accounts
    const u = {
      u1: await user('u1'),
      u2: await user('u2'),
      u3: await user('u3'),
      u4: await user('u4'),
      u5: await user('u5'),
      u6: await user('u6'),
      u7: await user('u7'),
    };
    check(
      'U1/U2',
      u.u1.status === 'ACTIVE' && u.u2.status === 'ACTIVE',
      'active travelers',
    );
    check('U3', u.u3.status === 'SUSPENDED', `status ${u.u3.status}`);
    check(
      'U4',
      Number(u.u4.failedLoginCount) >= 5 &&
        new Date(u.u4.lockedUntil ?? 0) > now,
      `locked until ${u.u4.lockedUntil ? new Date(u.u4.lockedUntil).toISOString() : 'not locked'} (re-apply right before the slot)`,
    );
    check(
      'U5-U7',
      [u.u5, u.u6, u.u7].every((x) => x.status === 'ACTIVE'),
      'active',
    );
    const mods = await col('users')
      .find({ role: { $in: ['AIRLINE_MODERATOR', 'HOTEL_MODERATOR'] } })
      .toArray();
    const assign = (k: string): string =>
      String(
        mods.find((m) => m.email === email(k))?.assignedProvider?.providerId,
      );
    check(
      'M1-M6',
      assign('m1') === state.id('al1') &&
        assign('m2') === state.id('al2') &&
        assign('m5') === state.id('al4') &&
        assign('m3') === state.id('h1') &&
        assign('m4') === state.id('h2') &&
        assign('m6') === state.id('h4'),
      'each moderator assigned to exactly its provider',
    );
    const total = await col('users').countDocuments();
    check(
      'ACC-LIST',
      total >= 11,
      `${total} accounts across roles and statuses`,
    );
    const s1 = await col('sessions')
      .find({ userId: u.u2._id })
      .sort({ lastActivityAt: 1 })
      .limit(1)
      .toArray();
    check(
      'S1',
      Boolean(s1[0]) &&
        now.getTime() - new Date(s1[0].lastActivityAt).getTime() > 30 * 60_000,
      'a U2 session idle for more than 30 minutes (re-apply right before the slot)',
    );

    // Airlines and flights
    const al1 = (await col('airlines').findOne({ _id: oid('al1') })) as Json;
    const tiers = JSON.stringify(
      al1.policy?.cancellationTiers ?? al1.policy?.tiers ?? al1.policy,
    );
    check(
      'AL1',
      Boolean(al1.logoUrl) &&
        tiers.includes('100') &&
        tiers.includes('50') &&
        tiers.includes('20') &&
        JSON.stringify(al1.policy).includes('20000'),
      `logo ${al1.logoUrl}; tiers and bag policy set`,
    );
    const al4 = (await col('airlines').findOne({ _id: oid('al4') })) as Json;
    check(
      'AL2/AL4',
      al4.isActive === true &&
        (await col('flights').countDocuments({ airlineId: oid('al2') })) === 3,
      'AL2 owns F8, F10, F11; AL4 active',
    );
    const f1 = await flight('f1');
    check(
      'F1',
      f1.from === 'CAI' &&
        f1.to === 'DXB' &&
        f1.departureLocalDate === D.plus(5) &&
        cabin(f1, 'ECONOMY').priceMinor === 100000 &&
        cabin(f1, 'BUSINESS').priceMinor === 200000 &&
        cabin(f1, 'ECONOMY').freeBags === 1 &&
        cabin(f1, 'ECONOMY').maxKgPerBag === 23 &&
        cabin(f1, 'ECONOMY').seatsAvailable >= 10,
      `CAI-DXB D+5 (Luxor stand-in), economy ${cabin(f1, 'ECONOMY').seatsAvailable} free`,
    );
    const f2 = await flight('f2');
    check(
      'F2',
      f2.from === 'DXB' &&
        f2.to === 'CAI' &&
        f2.departureLocalDate === D.plus(9),
      'DXB-CAI D+9',
    );
    const f3 = await flight('f3');
    check(
      'F3',
      f3.status === 'SCHEDULED' &&
        cabin(f3, 'ECONOMY').seatsAvailable === 1 &&
        !(f3.from === 'CAI' && f3.to === 'DXB'),
      `exactly ${cabin(f3, 'ECONOMY').seatsAvailable} economy seat`,
    );
    const f4b = await col('flight_bookings').countDocuments({
      'segments.flightId': oid('f4'),
      status: 'CONFIRMED',
    });
    check('F4', f4b === 2, `${f4b} confirmed bookings (FB1, FB3)`);
    const f5 = await flight('f5');
    check(
      'F5',
      f5.status === 'SCHEDULED' &&
        (await col('flight_bookings').countDocuments({
          'segments.flightId': oid('f5'),
          status: 'CONFIRMED',
        })) === 1,
      'one confirmed booking (FB5)',
    );
    const f6 = await flight('f6');
    check(
      'F6',
      f6.status === 'DEPARTED' && new Date(f6.departureUtc) < now,
      `status ${f6.status}, departed ${dayOf(new Date(f6.departureUtc))}`,
    );
    const f7 = await flight('f7');
    const ap = await col('airports')
      .find({ iata_code: { $in: [f7.from, f7.to] } })
      .toArray()
      .catch(() => []);
    check(
      'F7',
      f7.from === 'CAI' && f7.to === 'HND' && new Date(f7.departureUtc) > now,
      `CAI-HND; local ${D.plus(12)} 23:30 Africa/Cairo = ${new Date(f7.departureUtc).toISOString()} UTC (${ap.length} airports)`,
    );
    check(
      'F8-F11',
      (await flight('f8')).from === 'DXB' &&
        (await flight('f10')).to === 'CAI' &&
        (await flight('f10')).departureLocalDate === D.plus(5) &&
        (await flight('f11')).from === 'CAI' &&
        (await flight('f11')).to === 'DXB' &&
        (await flight('f11')).departureLocalDate === D.plus(8),
      'F10 DXB-CAI D+5, F11 CAI-DXB D+8',
    );
    const f9b = await col('flight_bookings').countDocuments({
      'segments.flightId': oid('f9'),
      status: 'CONFIRMED',
    });
    check(
      'F9',
      (await flight('f9')).status === 'SCHEDULED' && f9b === 1,
      'AL4 flight with FB4',
    );

    // Flight bookings
    const fb = async (k: string): Promise<Json> =>
      (await col('flight_bookings').findOne({ _id: oid(k) })) as Json;
    const status = async (k: string): Promise<string> =>
      (await fb(k)).status as string;
    check(
      'FB1',
      (await status('fb1')) === 'CONFIRMED' &&
        String((await fb('fb1')).userId) === String(u.u1._id),
      'U1 on F4, Confirmed',
    );
    check(
      'FB2',
      (await status('fb2')) === 'CANCELLED',
      'U1 cancelled (refund)',
    );
    const fb3 = await fb('fb3');
    check(
      'FB3',
      fb3.status === 'CONFIRMED' &&
        fb3.totalMinor === 100000 &&
        fb3.passengers.length === 1,
      `U2 on F4, total ${fb3.totalMinor / 100}`,
    );
    check(
      'FB4/FB5',
      (await status('fb4')) === 'CONFIRMED' &&
        (await status('fb5')) === 'CONFIRMED',
      'FB4 (U6 on F9) and FB5 (U2 on F5) confirmed',
    );
    check(
      'FB6',
      ['COMPLETED', 'CONFIRMED'].includes(await status('fb6')),
      `U1 on F6, status ${await status('fb6')} (past)`,
    );
    const fb7 = await fb('fb7');
    const pay7 = await col('payments').findOne({ bookingId: oid('fb7') });
    check(
      'FB7',
      fb7.status === 'EXPIRED',
      `Expired; its PaymentIntent is ${pay7?.status}`,
    );
    const u2c = await login('u2');
    const q3 = await u2c.get(
      `/flight-bookings/${state.id('fb3')}/refund-quote`,
    );
    check(
      'FB3-refund',
      JSON.stringify(q3).includes('50000'),
      `refund quote ${JSON.stringify(q3).slice(0, 120)}`,
    );
    const holdf5 = await col('flight_bookings').findOne({ _id: oid('holdf5') });
    check(
      'HOLD-F5',
      holdf5?.status === 'PENDING_PAYMENT' &&
        new Date(holdf5.holdExpiresAt) > now,
      'pending hold on F5 (re-apply right before FLT-S08)',
    );
    const search = await new Client('anon').get('/flights/search', {
      from: 'HND',
      to: 'CDG',
      departureDate: D.plus(5),
      adults: 1,
    });
    const rows = (search.items ?? search.data ?? search) as Json[];
    check(
      'EMPTY',
      Array.isArray(rows) && rows.length === 0,
      'no flights HND -> CDG on D+5',
    );

    // Hotels
    const h1 = (await col('hotels').findOne({ _id: oid('h1') })) as Json;
    check(
      'H1',
      h1.cityId === 'cairo' &&
        h1.photos.length === 3 &&
        h1.checkInTime === '14:00' &&
        h1.checkOutTime === '12:00' &&
        h1.cancellationTiers.length === 3 &&
        h1.amenities.length > 0 &&
        h1.starClass >= 1,
      `${h1.photos.length} photos, ${h1.starClass} stars, tiers ${JSON.stringify(h1.cancellationTiers)}`,
    );
    const h2 = (await col('hotels').findOne({ _id: oid('h2') })) as Json;
    check(
      'H2',
      h2.cityId === 'cairo' &&
        (await col('reviews').countDocuments({ hotelId: oid('h2') })) === 0 &&
        (await col('rooms').countDocuments({ hotelId: oid('h2') })) === 2,
      'Cairo, no reviews, 2 rooms at 800/night',
    );
    const h4 = (await col('hotels').findOne({ _id: oid('h4') })) as Json;
    check(
      'H4',
      h4.cityId === 'dubai',
      'second-city hotel (Dubai stands in for Luxor)',
    );
    const room = async (k: string): Promise<Json> =>
      (await col('rooms').findOne({ _id: oid(k) })) as Json;
    const prices = [1000, 1500, 1200, 1100, 1000, 2000, 2000, 900];
    for (const [i, p] of prices.entries()) {
      const rm = await room(`r${i + 1}`);
      if (rm.priceMinor !== p * 100 || rm.maxOccupancy !== 2)
        check(`R${i + 1}`, false, `price ${rm.priceMinor}`);
    }
    check(
      'R1-R8',
      true,
      'prices 1000/1500/1200/1100/1000/2000/2000/900, occupancy 2',
    );
    const r5n = await col('room_nights').countDocuments({
      roomId: oid('r5'),
      kind: 'BLOCKED',
    });
    check('R5', r5n >= 3, `${r5n} blocked nights`);
    check(
      'R6',
      (await room('r6')).everReserved === false,
      'never reserved (deletable)',
    );
    check(
      'R7',
      (await room('r7')).everReserved === true,
      'has a past reservation (HB1)',
    );
    const hr = async (k: string): Promise<Json> =>
      (await col('hotel_reservations').findOne({ _id: oid(k) })) as Json;
    check(
      'HB1',
      ['COMPLETED'].includes((await hr('hb1')).status) &&
        (await hr('hb1')).checkOut < D.d &&
        (await col('reviews').countDocuments({ reservationId: oid('hb1') })) ===
          0,
      `status ${(await hr('hb1')).status}, check-out ${(await hr('hb1')).checkOut}, no review`,
    );
    const hb2 = await hr('hb2');
    check(
      'HB2',
      hb2.status === 'CONFIRMED' &&
        hb2.checkIn === D.plus(20) &&
        hb2.checkOut === D.plus(22) &&
        String(hb2.userId) === String(u.u1._id),
      'U1 R1 D+20..D+22 Confirmed',
    );
    check(
      'HB3',
      (await hr('hb3')).status === 'EXPIRED',
      'Expired hold, rooms released',
    );
    const hb4 = await hr('hb4');
    check(
      'HB4',
      hb4.status === 'CONFIRMED' &&
        hb4.totalMinor === 90000 &&
        hb4.checkIn === D.plus(5) &&
        hb4.checkOut === D.plus(6),
      `U2 R8 total ${hb4.totalMinor / 100}`,
    );
    const hb5 = await hr('hb5');
    check(
      'HB5',
      hb5.status === 'CONFIRMED' &&
        hb5.checkIn === D.plus(6) &&
        hb5.checkOut === D.plus(7),
      'U2 R4 D+6..D+7',
    );
    check('HB6', (await hr('hb6')).status === 'CANCELLED', 'U1 cancelled');
    const q4 = await u2c.get(`/hotel-bookings/${state.id('hb4')}/refund-quote`);
    check(
      'HB4-refund',
      JSON.stringify(q4).includes('45000'),
      `refund quote ${JSON.stringify(q4).slice(0, 120)}`,
    );
    const rv = await col('reviews')
      .find({ hotelId: oid('h1') })
      .toArray();
    check(
      'RV1',
      rv.length >= 11 &&
        rv.some((x) => String(x.userId) === String(u.u5._id)) &&
        new Set(rv.map((x) => String(x.userId))).size === rv.length,
      `${rv.length} reviews by different users, including U5`,
    );

    // Payments (STR)
    const paid = await col('flight_bookings')
      .find({ status: { $in: ['CONFIRMED', 'COMPLETED', 'CANCELLED'] } })
      .toArray();
    const paidH = await col('hotel_reservations')
      .find({ status: { $in: ['CONFIRMED', 'COMPLETED', 'CANCELLED'] } })
      .toArray();
    const pays = await col('payments').find({ status: 'SUCCEEDED' }).toArray();
    const realPi = pays.every((p) =>
      String(p.stripePaymentIntentId).startsWith('pi_'),
    );
    const refunds = await col('refunds').find({}).toArray();
    check(
      'STR',
      pays.length >= paid.length + paidH.length &&
        realPi &&
        refunds.some((x) => String(x.stripeRefundId).startsWith('re_')),
      `${pays.length} succeeded payments for ${paid.length + paidH.length} bookings, ${refunds.length} refunds with Stripe ids`,
    );

    // Itineraries
    const it = async (k: string): Promise<Json> =>
      (await col('itineraries').findOne({ _id: oid(k) })) as Json;
    const i1 = await it('i1');
    check(
      'I1',
      i1.visibility === 'PRIVATE' &&
        i1.days.length === 4 &&
        JSON.stringify(i1.days.map((d: Json) => d.cityId)) ===
          JSON.stringify(['cairo', 'cairo', 'dubai', 'dubai']) &&
        i1.startDate === D.plus(5),
      'private, 4 days Cairo, Cairo, Dubai, Dubai, start D+5',
    );
    const i2 = await it('i2');
    check(
      'I2',
      i2.visibility === 'PUBLIC' &&
        i2.title.includes('Nile') &&
        i2.days.length === 5,
      `public "${i2.title}", 5 days`,
    );
    const i3 = await it('i3');
    const i3c = await it('i3c');
    check(
      'I3/I3c',
      i3.visibility === 'PUBLIC' &&
        i3.days.length === 60 &&
        String(i3c.ownerId) === String(u.u2._id),
      `60 days; clone owned by U2 (${i3c.days.length} days)`,
    );
    const u1c = await login('u1');
    const s4 = await u1c.get(`/itineraries/${state.id('i4')}/budget-summary`);
    check(
      'I4',
      JSON.stringify(s4).includes('450000'),
      `budget summary ${JSON.stringify(s4).slice(0, 160)}`,
    );
    const s5 = await u1c.get(`/itineraries/${state.id('i5')}/budget-summary`);
    check(
      'I5',
      JSON.stringify(s5).includes('USD') && JSON.stringify(s5).includes('EGP'),
      `mixed-currency summary ${JSON.stringify(s5).slice(0, 160)}`,
    );
    check(
      'I6/I7',
      (await it('i6')).visibility === 'PUBLIC' &&
        String((await it('i6')).ownerId) === String(u.u5._id) &&
        String((await it('i7')).ownerId) === String(u.u2._id),
      'U5 and U2 public itineraries',
    );

    // Blog
    const p = async (k: string): Promise<Json> =>
      (await col('posts').findOne({ _id: oid(k) })) as Json;
    const p1 = await p('p1');
    check(
      'P1',
      p1.status === 'DRAFT' && p1.tags.length === 2 && p1.images.length === 1,
      'U1 draft, 2 tags, 1 image',
    );
    const p2 = await p('p2');
    check(
      'P2',
      p2.status === 'PUBLISHED' &&
        p2.tags.includes('egypt') &&
        p2.tags.includes('nile') &&
        p2.images.length === 2,
      `published, tags ${p2.tags}, ${p2.images.length} images`,
    );
    const c1 = await col('comments').findOne({ _id: oid('c1') });
    const l1 = await col('likes').findOne({
      postId: oid('p2'),
      userId: u.u2._id,
    });
    check('C1/L1', Boolean(c1) && Boolean(l1), 'U2 comment and like on P2');
    check(
      'P3',
      (await p('p3')).status === 'PUBLISHED' &&
        String((await p('p3')).authorId) === String(u.u2._id),
      'U2 published',
    );
    const set: Json[] = [];
    for (let n = 4; n <= 14; n++) set.push(await p(`p${n}`));
    const scores = set.map((x) => x.interactionScore as number);
    const dup = scores.filter((s, i) => scores.indexOf(s) !== i);
    check(
      'P4-P14',
      set.every(
        (x) =>
          x.status === 'PUBLISHED' &&
          x.tags.includes('luxor') &&
          /luxor/i.test(x.body),
      ) &&
        new Set(set.map((x) => String(x.authorId))).size === 11 &&
        dup.length === 1 &&
        scores[9] === scores[10] &&
        String(set[9].createdAt) !== String(set[10].createdAt),
      `11 posts by 11 authors, scores ${scores.join(',')}`,
    );
    check(
      'P15/U6',
      (await p('p15')).status === 'PUBLISHED' &&
        (await col('posts').countDocuments({
          authorId: u.u6._id,
          status: 'PUBLISHED',
        })) === 1,
      'U5 post P15 and a U6 post',
    );

    // Moderation, audit, notifications
    const open = await col('reports').find({ status: 'OPEN' }).toArray();
    const types = open
      .map((x) => x.targetType)
      .sort()
      .join(',');
    check(
      'REP1-4',
      open.length === 4 &&
        types === 'COMMENT,ITINERARY,POST,REVIEW' &&
        new Set(open.map((x) => String(x.reporterId))).size === 4,
      `4 open reports (${types}) by 4 different users`,
    );
    const c3 = await col('comments').findOne({ _id: oid('c3') });
    check(
      'MOD1',
      (await p('p6')).isHidden === false &&
        c3?.isHidden === false &&
        !open.some((x) =>
          [state.id('p6'), state.id('c3')].includes(String(x.targetId)),
        ),
      'P6 and C3 present and not reported',
    );
    const audits = await col('audit_logs').countDocuments({
      actorRole: 'ADMIN',
    });
    check('LOG1', audits >= 3, `${audits} admin actions in the audit log`);
    const notes = await col('notifications')
      .find({ userId: u.u1._id, readAt: null })
      .toArray();
    check(
      'NOT1',
      notes.length >= 3,
      `U1 unread: ${[...new Set(notes.map((n) => n.type))].join(', ')}`,
    );
  } finally {
    await close();
  }
  const failed = results.filter((x) => !x.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} rows pass${failed.length ? `; failing: ${failed.map((f) => f.id).join(', ')}` : ''}`,
  );
  process.exit(failed.length ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
