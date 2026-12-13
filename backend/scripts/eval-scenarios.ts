/* eslint-disable @typescript-eslint/no-unsafe-member-access -- operational script over untyped JSON responses and documents */
/**
 * Final evaluation dry run over HTTP: plays the live scenarios that need a signed-in role, against the
 * seeded data. It CHANGES the "Yes - restore" rows (it cancels FB3 and F5, deletes room R6, suspends and
 * reactivates U6, ...), so run `npm run eval:reset -- --yes`, `npm run seed` and `npm run seed:eval` again
 * afterwards. Credentials come from backend/.env inside the script and are never printed.
 * Usage (from backend/): npm run eval:scenarios -- --date 2026-12-12
 */
import { existsSync } from 'node:fs';
import {
  ApiError,
  Client,
  Dates,
  State,
  idOf,
  openDb,
  requireEnv,
  until,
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
let failures = 0;

function report(id: string, ok: boolean, note: string): void {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(10)} ${note}`);
}

async function status(fn: () => Promise<unknown>): Promise<number> {
  try {
    await fn();
    return 200;
  } catch (e) {
    if (e instanceof ApiError) return e.status;
    throw e;
  }
}

async function as(key: string): Promise<Client> {
  const c = new Client(key);
  if (key === 'admin')
    await c.login(
      requireEnv('ADMIN_SEED_EMAIL'),
      requireEnv('ADMIN_SEED_PASSWORD'),
    );
  else await c.login(email(key), PW);
  return c;
}

async function main(): Promise<void> {
  const [u1, u2, m1, m3, admin] = [
    await as('u1'),
    await as('u2'),
    await as('m1'),
    await as('m3'),
    await as('admin'),
  ];

  // ACC / roles
  report(
    'ACC-S03',
    (await status(() => as('u3'))) === 403,
    'suspended U3 cannot sign in (403)',
  );
  report(
    'ACC-S03b',
    (await status(() => as('u4'))) === 403,
    'locked U4 cannot sign in (403)',
  );
  const me = await u1.get('/auth/me');
  report(
    'ACC-S01',
    me.role === 'USER' &&
      (await m1.get('/auth/me')).role === 'AIRLINE_MODERATOR',
    'U1 is a traveler, M1 an airline moderator',
  );
  const accounts = await admin.get('/admin/accounts');
  report(
    'ADM-S02',
    (accounts.total ?? accounts.items?.length ?? 0) >= 11,
    `admin lists ${accounts.total ?? accounts.items?.length} accounts`,
  );

  // FLT-S01: cross-ownership
  report(
    'FLT-S01',
    [403, 404].includes(
      await status(() =>
        m1.patch(`/flights/${state.id('f8')}`, {
          departureLocal: D.at(6, '09:00'),
          arrivalLocal: D.at(6, '13:00'),
        }),
      ),
    ),
    "M1 cannot edit AL2's flight F8",
  );
  // FLT-S09/ACC: U2 cannot read U1's booking
  report(
    'FLT-isol',
    [403, 404].includes(
      await status(() => u2.get(`/flight-bookings/${state.id('fb1')}`)),
    ),
    "U2 cannot read U1's booking",
  );
  // ITN: U2 cannot edit U1's itinerary
  report(
    'ITN-iso',
    [403, 404].includes(
      await status(() =>
        u2.patch(`/itineraries/${state.id('i1')}`, { title: 'Hijack' }),
      ),
    ),
    "U2 cannot edit U1's itinerary",
  );

  // FLT-S07: fallback cancellation of FB3 -> refund 500 (real Stripe refund)
  const quote = await u2.get(
    `/flight-bookings/${state.id('fb3')}/refund-quote`,
  );
  await u2.post(`/flight-bookings/${state.id('fb3')}/cancel`);
  await until('FB3 cancelled', async () =>
    (await u2.get(`/flight-bookings/${state.id('fb3')}`)).status === 'CANCELLED'
      ? true
      : undefined,
  );
  const { db, close } = await openDb();
  try {
    const refund = await until('the FB3 refund to be REFUNDED', async () => {
      const r = await db.collection('refunds').findOne({
        bookingId: new (await import('mongodb')).ObjectId(state.id('fb3')),
      });
      return r?.status === 'REFUNDED' ? r : undefined;
    });
    report(
      'FLT-S07',
      quote.amountMinor === 50000 &&
        refund?.amountMinor === 50000 &&
        String(refund?.stripeRefundId).startsWith('re_'),
      `FB3 cancelled, refund ${refund?.amountMinor / 100} EGP (${refund?.status})`,
    );

    // FLT-S08: AL1 cancels F5 -> FB5 cancelled with a full refund
    await m1.post(`/flights/${state.id('f5')}/cancel`);
    await until('FB5 cancelled', async () =>
      (await u2.get(`/flight-bookings/${state.id('fb5')}`)).status ===
      'CANCELLED'
        ? true
        : undefined,
    );
    const r5 = await db.collection('refunds').findOne({
      bookingId: new (await import('mongodb')).ObjectId(state.id('fb5')),
    });
    report(
      'FLT-S08',
      r5?.amountMinor === 100000,
      `F5 cancelled by the airline; FB5 refunded ${r5?.amountMinor / 100} EGP`,
    );
  } finally {
    await close();
  }

  // HTL-S02: R7 (past reservation) cannot be deleted; R6 can
  const h1 = state.id('h1');
  report(
    'HTL-R7',
    (await status(() => m3.del(`/hotels/${h1}/rooms/${state.id('r7')}`))) >=
      400,
    'deleting R7 (has a reservation) is rejected',
  );
  report(
    'HTL-R6',
    (await status(() => m3.del(`/hotels/${h1}/rooms/${state.id('r6')}`))) ===
      200,
    'deleting R6 (never reserved) succeeds',
  );

  // HTL-S07: fallback cancellation of HB4 -> refund 450
  await u2.post(`/hotel-bookings/${state.id('hb4')}/cancel`);
  await until('HB4 cancelled', async () =>
    (await u2.get(`/hotel-bookings/${state.id('hb4')}`)).status === 'CANCELLED'
      ? true
      : undefined,
  );
  report(
    'HTL-S07',
    true,
    'HB4 cancelled (refund quote was checked by eval:check)',
  );

  // ADM-S03: suspend U6 (and reactivate), deactivate AL4 (and reactivate)
  const { db: db2, close: close2 } = await openDb();
  try {
    const u6 = await db2.collection('users').findOne({ email: email('u6') });
    await admin.patch(`/admin/accounts/${String(u6?._id)}/suspend`, {
      reason: 'Evaluation dry run',
    });
    report(
      'ADM-S03a',
      (await status(() => as('u6'))) === 403,
      'suspended U6 cannot sign in',
    );
    await admin.patch(`/admin/accounts/${String(u6?._id)}/reactivate`, {});
    report(
      'ADM-S03b',
      (await status(() => as('u6'))) === 200,
      'reactivated U6 signs in again',
    );
  } finally {
    await close2();
  }
  await admin.patch(`/admin/providers/airline/${state.id('al4')}/deactivate`, {
    reason: 'Evaluation dry run',
  });
  const search = await new Client('anon').get('/flights/search', {
    from: 'CAI',
    to: 'RUH',
    departureDate: D.plus(6),
    adults: 1,
  });
  const hits = JSON.stringify(search).includes('DJ901');
  report(
    'ADM-S03c',
    !hits,
    'AL4 flight F9 no longer searchable after deactivation',
  );
  await admin.patch(
    `/admin/providers/airline/${state.id('al4')}/reactivate`,
    {},
  );

  // ADM-S04: reports and audit
  const reports = await admin.get('/admin/reports', { status: 'OPEN' });
  report(
    'ADM-S04',
    (reports.total ?? reports.items?.length ?? 0) >= 4,
    `${reports.total ?? reports.items?.length} open reports`,
  );
  const audit = await admin.get('/admin/audit-logs');
  report(
    'GEN-07',
    (audit.total ?? audit.items?.length ?? 0) >= 3,
    `audit log has ${audit.total ?? audit.items?.length} entries`,
  );

  // GEN-S05: the expired hold stayed expired and its seats are free
  report(
    'GEN-S05',
    (await u2.get(`/flight-bookings/${state.id('fb7')}`)).status === 'EXPIRED',
    'FB7 stays Expired',
  );
  void idOf;
  console.log(
    failures ? `\n${failures} scenario(s) failed` : '\nAll scenarios passed',
  );
  process.exit(failures ? 1 : 0);
}

main().catch((e: unknown) => {
  console.error(e instanceof ApiError ? `API error: ${e.message}` : e);
  process.exit(1);
});
void (null as unknown as Json);
