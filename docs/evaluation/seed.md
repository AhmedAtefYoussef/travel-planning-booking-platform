# Final evaluation seed

Everything on the "Final Evaluation seed data" Seed List, built through the running API with real Stripe test
payments. One date drives it: **D** is the evaluation date, **D+N** is N days later.

## Commands (from `backend/`)

| Step | Command |
|---|---|
| Empty the database (keeps `audit_logs`, LOG1) | `npm run eval:reset -- --yes` |
| Reference data and the admin | `npm run seed` |
| The test files (IMG) | `npm run eval:media` |
| Everything else | `npm run seed:eval -- --date YYYY-MM-DD` |
| Rows that expire (U4 lock, S1, HOLD-F5) | `npm run seed:eval -- --date YYYY-MM-DD --reapply` |
| Check every row | `npm run eval:check -- --date YYYY-MM-DD` |
| Dry run of the signed-in scenarios (changes the "restore" rows) | `npm run eval:scenarios -- --date YYYY-MM-DD` |

The seed needs the API running with `RATE_LIMIT_ENABLED=false` and `UPLOAD_STORAGE=mongo` (images then live in
MongoDB, so the deployed API serves them too), and `stripe listen --forward-to localhost:3000/api/payments/webhook`
running with the API using that session's signing secret as `STRIPE_WEBHOOK_SECRET`. `EVAL_PASSWORD` in
`backend/.env` is the password of every seeded account except the admin (`ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD`).

After `eval:reset`, restart the API once so it caches the exchange rates again (FX1: it fetches them when it starts and then hourly).

Right before your slot: `--reapply` (the lock lasts 15 minutes, the hold 10), then `eval:check`.
Afterwards (or after the dry run): reset, seed, `seed:eval`, `eval:check` again.

## Accounts (`@eval.example.com`)

| Seed ID | Email | Role / state |
|---|---|---|
| A1 | `ADMIN_SEED_EMAIL` | Admin |
| U1 | `u1` | Traveler, main (FB1, HB2 never cancelled) |
| U2 | `u2` | Traveler, second (FB3, FB5, HB4, HB5, I3c, I7) |
| U3 | `u3` | Suspended |
| U4 | `u4` | Locked 15 minutes after `--reapply` |
| U5 | `u5` | Disposable (P15, I6, comment on P2, review in RV1) |
| U6 | `u6` | For suspension (FB4, a published post) |
| U7 | `u7` | For the admin password reset |
| M1, M2, M5 | `m1`, `m2`, `m5` | Airline moderators of AL1, AL2, AL4 |
| M3, M4 | `m3`, `m4` | Hotel moderators of H1, H2 |
| M6 | `m6` | Hotel moderator of H4 (optional in the workbook; needed to add its rooms) |
| extra | `t01` - `t11` | Travelers who wrote P4-P14 and the RV1 reviews |

Not seeded, as the workbook says: NEW-MOD, a live registration email, AL3 / H3. Use unused emails such as
`new.moderator@eval.example.com`.

## What was built

- **Flights** (AL1 = Nile Wings `NW`, AL2 = Sahara Air `SH`, AL4 = Delta Jet `DJ`; fares in EGP):
  F1 `NW101` CAI-DXB D+5 (economy 1,000 with 1 free bag of 23 kg, business 2,000, 40 economy seats), F2 `NW102`
  DXB-CAI D+9, F3 `NW301` CAI-LHR D+6 with exactly one economy seat, F4 `NW401` CAI-CDG D+5 (FB1, FB3), F5 `NW501`
  CAI-RUH D+7 (FB5), F6 `NW601` CAI-FRA (moved to D-3, status Departed; FB6), F7 `NW701` CAI-HND D+12 23:30 Cairo
  time = 21:30 UTC (Tokyo is nine hours ahead of UTC), F8 `SH801`, F9 `DJ901` (FB4), F10 `SH1001` DXB-CAI D+5,
  F11 `SH1101` CAI-DXB D+8. EMPTY: HND to CDG on D+5 has no flights.
- **Hotels**: H1 Nile Grand Hotel (Cairo, 5 stars, 3 photos, 14:00 / 12:00, tiers 7 d 100 %, 3 d 50 %, 1 d 20 %,
  rooms 101-108 = R1-R8, free D+1 to D+30, R5 blocked D+5 to D+8), H2 Pyramids Budget Inn (Cairo, two rooms at
  800, no reviews), H4 Marina Skyline Suites (Dubai).
- **Bookings**: FB1-FB7 and HB1-HB6 as listed; every confirmed one is a real Stripe test PaymentIntent confirmed
  with `pm_card_visa` and the webhook; FB2 and HB6 were cancelled with real refunds (STR). FB7 and HB3 are holds
  moved back 30 minutes so the expiry job released them (the PaymentIntent of FB7 was cancelled). HB1 and the
  eleven RV1 stays were paid, then moved into the past so the lifecycle job completed them.
- **Itineraries** I1-I7, **blog** P1-P16 with C1/L1/C2/C3, **reports** REP1-REP4, **notifications** NOT1 (booking
  confirmed, cancelled, refunded, and a schedule change on F4), cached FX rates (FX1).

## Differences from the workbook

- **Luxor.** The workbook uses Luxor (city) and LXR (airport), which are not in the official datasets, and says
  "no invented cities/airports". **Dubai / DXB** stands in everywhere: F1/F2 are CAI-DXB-CAI, H4 is in Dubai, I1
  runs Cairo, Cairo, Dubai, Dubai, and I2 spans Cairo and Dubai (Cairo is the only Egyptian city, and a transport
  entry needs two different cities). The "Luxor" blog posts keep the word in their text and tag.
- **Currency**: the platform currency is EGP (`PLATFORM_CURRENCY`, `NEXT_PUBLIC_PLATFORM_CURRENCY`).
- **Stripe webhook on the deployed API**: `STRIPE_WEBHOOK_SECRET` there is not the signing secret of a dashboard
  endpoint yet, so payments made on the deployed site do not confirm. Add
  `https://travel-platform-api-one.vercel.app/api/payments/webhook` in the Stripe test dashboard (events
  `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`) and
  put its signing secret in the API project's `STRIPE_WEBHOOK_SECRET`.
