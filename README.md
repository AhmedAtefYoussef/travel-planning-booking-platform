# Travel Planning and Booking Platform

GIU Software Project I (Winter 2026). One web platform for flight and hotel booking, itinerary planning and budgeting, and travel blogging, built with the MVC stack from the brief:

| Layer | Technology | Folder |
|---|---|---|
| Model | MongoDB Atlas + Mongoose schemas and NestJS services | `backend/src/modules/*` |
| Controller | NestJS REST controllers, documented in Swagger | `backend/src/modules/*` |
| View | Next.js (App Router, TypeScript), Milestone 2 | `frontend/` |

## Live deployment

| Part | URL | Status |
|---|---|---|
| Frontend (Next.js) | https://travel-planning-booking-platform-six.vercel.app | Live |
| API (NestJS) | https://travel-platform-api-one.vercel.app/api | Live; health at [`/api/health`](https://travel-platform-api-one.vercel.app/api/health) |
| Swagger UI | https://travel-platform-api-one.vercel.app/api/docs | Live |

- **Version:** `main` at release #376 (CodeQL fixes on top of the final evaluation release #371).
- **Deployed:** 2026-12-13. This was a clean redeploy: both Vercel projects were rebuilt without the build cache, and every earlier deployment was deleted.
- **Hosting:** Vercel free plan, with two projects deployed from the CLI. Neither is connected to Git. Both use the shared Atlas database, the platform currency EGP, and Stripe in test mode. Stripe sends its webhooks to the live API. Email goes to an
  Ethereal test inbox (see [`docs/deployment/README.md`](docs/deployment/README.md)).
- **Checked live after the deploy:** every page loads, prices show in EGP, the API health check reports the database up, signed-out requests get 401, hotel search and the blog return data, uploaded images are served, and neither project logged runtime errors.

To redeploy, see [`docs/deployment/README.md`](docs/deployment/README.md). Run `vercel deploy --prod` from `backend/` for the API, and from the repository root for the frontend.

**Final evaluation data:** `npm run eval:reset`, `npm run seed`, `npm run seed:eval -- --date YYYY-MM-DD` and `npm run eval:check` rebuild and verify the Seed List of the final evaluation; see [`docs/evaluation/seed.md`](docs/evaluation/seed.md).

## Repository layout

```
backend/            NestJS API (Milestone 1)
  src/config/       environment validation (fails fast on a missing or unsafe variable)
  src/common/       shared infrastructure: validation, errors, pagination, auth decorators, utils, contracts
  src/modules/      one folder per feature module: auth, users, flights, hotels, bookings, payments, reference,
                    audit, health and a development-only diagnostics module
  scripts/          seed, db:check, OpenAPI generation and the Swagger contract checks
frontend/           Next.js app (Milestone 2)
docs/requirements/  requirements.json (from the official workbook) and traceability.md
docs/architecture/  ERD and architecture decision records (ADRs)
docs/api/           API conventions, the Swagger demo script and the exported openapi.json
AI_PROMPTS.txt      mandatory AI prompt log (brief section 11.1)
.env.example        every environment variable the backend needs, without values
```

## Getting started

Prerequisites: Node.js 22 LTS or newer, npm, Git, a MongoDB connection string for the team Atlas cluster (a replica
set: payments and bookings use transactions) and, for the payment demo, a Stripe account in test mode with the
[Stripe CLI](https://docs.stripe.com/stripe-cli) logged in.

```bash
git clone https://github.com/AhmedAtefYoussef/travel-planning-booking-platform.git
cd travel-planning-booking-platform
cd backend && npm install
cp ../.env.example .env         # then fill in MONGODB_URI and the secrets you were given privately
npm run seed                    # reference data (GEN-12) and the admin account (ACC-18); safe to run again
npm run seed:demo               # optional: demo airline, hotel, flights, rooms and accounts; safe to run again
npm run start:dev               # http://localhost:3000/api, Swagger at http://localhost:3000/api/docs
```

`npm run seed` loads the official reference datasets from `backend/seed/data` (Countries, Cities, Airports and
Attractions CSVs, brief section 5.1) and derives the supported currencies from Countries.csv. It validates the files
first and writes nothing if a rule fails. Records are upserted by their dataset ids (country `code`, `city_id`,
`iata_code`, `attraction_id`), so running it again never creates duplicates. It also creates the admin from
`ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` (an existing admin is left unchanged).

`npm run seed:demo` (run `seed` first) adds "Demo Air" with two flights and its moderator, "Demo Nile Hotel" with two
rooms and its moderator, and one traveller. It goes through the same services as the API, needs `DEMO_PASSWORD`, and
running it again changes nothing. It prints the ids of the demo airline, flights, cabins, hotel and rooms (never a
password) for the Swagger demo script; the demo flights and hotel dates are in March 2028, so bump them in
`backend/scripts/demo-data.ts` after that.

`backend/.env` is gitignored. Never commit it, and never paste the connection string into chat, issues or AI tools.

### Environment variables

Copy `.env.example` to `backend/.env`. The API validates it at startup and refuses to boot on a missing or malformed
required variable, naming it. The file holds placeholders only.

| Variable | Required | Meaning and example |
|---|---|---|
| `NODE_ENV` | yes | `development`, `test` or `production` |
| `PORT` | no (3000) | HTTP port |
| `CORS_ORIGINS` | no | Comma-separated origins allowed to send cookies, e.g. `http://localhost:3001` |
| `MONGODB_URI` | yes | `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/travel_platform?...`; the path must be `/travel_platform` |
| `JWT_SECRET` | yes | 32 or more random characters |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | yes | Token lifetimes, e.g. `15m`, `7d` |
| `SESSION_IDLE_MINUTES` | yes | Idle minutes before a session ends, e.g. `30` |
| `COOKIE_SECURE` | yes | `true` (the example default: Chrome, Edge and Firefox keep Secure cookies on `http://localhost`); `false` only for Safari or a plain-http LAN address. Production refuses `false` |
| `AUTH_STUB` | no (false) | `true` accepts the `x-dev-user` header (local development only); set `false` for the demo and any shared environment |
| `SWAGGER_ENABLED` | no (on outside production) | serve Swagger UI at `/api/docs`; unset means on in development and test, off in production; set `true` to opt a deployment in (ADR-0006) |
| `RATE_LIMIT_ENABLED` | no (on outside test) | per-IP request limits: 10 logins or registrations, 20 payments, 120 other requests a minute (ADR-0007); `false` turns them off |
| `TRUST_PROXY` | no | who may report the client IP in `X-Forwarded-For` so the rate limit sees client IPs: a number of proxies, or a list such as `loopback,10.0.0.0/8` (safer); leave unset when the API is reached directly. Behind the Next.js server, list its address (ADR-0007) |
| `PLATFORM_CURRENCY` | yes | The one currency of every price, e.g. `EGP` (the final evaluation currency) (one of AED, EGP, EUR, GBP, JPY, SAR, USD) |
| `STRIPE_SECRET_KEY` | yes | Stripe test key, `sk_test_...` (live keys are refused) |
| `STRIPE_WEBHOOK_SECRET` | yes | The `whsec_...` that `stripe listen` prints (see below) |
| `FX_API_KEY`, `FX_API_BASE_URL` | yes | Exchange-rate service key and URL (ITN-18); server-side only |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | no | SMTP server for email (GEN-01-B). Empty `SMTP_HOST`: no email is sent, only logged. In development use an [Ethereal](https://ethereal.email) test inbox (`smtp.ethereal.email`, port `587`), which catches mail without delivering it |
| `MAIL_FROM` | no | Sender of every email, e.g. `Travel Platform <no-reply@travel.local>` |
| `APP_URL` | no (first CORS origin) | Frontend URL used for links in emails, e.g. `http://localhost:3001` |
| `UPLOAD_DIR` | yes | Where uploaded images are stored, e.g. `./uploads` |
| `UPLOAD_STORAGE` | no | `disk` (default) or `mongo`: keep images in MongoDB when there is no persistent disk (Vercel) |
| `CRON_SECRET` | no | Bearer secret of `GET /api/internal/jobs/run`, called by Vercel Cron; unset means that endpoint answers 401 (see `docs/deployment/README.md`) |
| `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` | yes | The administrator `npm run seed` creates |
| `DEMO_PASSWORD` | only for `seed:demo` | The password of the demo moderators and traveller |

Password rules (everywhere a password is set, including both seed passwords): at least 8 characters, at least one
letter and one digit, at most 72 bytes.

### Seeded accounts

| Role | Email | Password | Created by |
|---|---|---|---|
| Administrator | `ADMIN_SEED_EMAIL` (`admin@example.com` in `.env.example`) | `ADMIN_SEED_PASSWORD` | `npm run seed` |
| Airline moderator (Demo Air) | `demo.airline@example.com` | `DEMO_PASSWORD` | `npm run seed:demo` |
| Hotel moderator (Demo Nile Hotel) | `demo.hotel@example.com` | `DEMO_PASSWORD` | `npm run seed:demo` |
| Traveller | `demo.traveller@example.com` | `DEMO_PASSWORD` | `npm run seed:demo` |

The demo moderators are not forced to change their password at first login. Moderators an admin creates through
`POST /api/admin/moderators` are (ACC-13); any traveller can sign up with `POST /api/auth/register`.

## Run the Milestone 1 demo in Swagger

Swagger is at http://localhost:3000/api/docs. Sign in with real cookies: `POST /api/auth/login` sets httpOnly
cookies, and Swagger sends them with every later call. For this, set `AUTH_STUB=false` in `backend/.env`; the
`x-dev-user` stub is only a development shortcut.

The step-by-step call order per role (Administrator, Airline moderator, Hotel moderator, Traveller), with request
bodies and expected statuses, is in **[docs/api/demo-script.md](docs/api/demo-script.md)**. The exported
specification is [docs/api/openapi.json](docs/api/openapi.json) (refresh with `npm run openapi:export`).

### Stripe test mode

`STRIPE_SECRET_KEY` must be a test key (`sk_test_...`); the backend refuses any other. With the Stripe CLI (1.55 or
newer) logged in to the same test account, forward the events the API handles (one line):

```bash
stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,payment_intent.canceled,refund.created,refund.updated,refund.failed --forward-to localhost:3000/api/payments/webhook
```

It prints a `whsec_...` signing secret. Use it as `STRIPE_WEBHOOK_SECRET`, either in `backend/.env` or as an override
for one run (Git Bash or Linux: `STRIPE_WEBHOOK_SECRET=whsec_... npm run start:dev`; PowerShell:
`$env:STRIPE_WEBHOOK_SECRET='whsec_...'; npm run start:dev`), and restart the API. Then, with the
`paymentIntentId` from `POST /api/payments`:

```bash
stripe payment_intents confirm <paymentIntentId> --payment-method pm_card_visa
```

`pm_card_chargeDeclined` makes the attempt fail (`POST /api/payments/{id}/retry` then tries again until the hold
ends). Only the signature-verified webhook confirms a booking; card details never reach this API.

### Swagger evidence (Milestone 1)

Every endpoint of the project description, section 8, has Swagger UI screenshots on the evidence-only branch
[`docs/milestone-1-swagger-evidence`](https://github.com/AhmedAtefYoussef/travel-planning-booking-platform/tree/docs/milestone-1-swagger-evidence). It is never merged. Its
README indexes each endpoint with its requirement ID, Jira key and screenshots, and has 0 coverage gaps. To
regenerate the index, run `node tools/build-index.mjs` on that branch. Pull requests link their screenshots
there instead of committing images to `develop`.

## Feature map

Each module, its Swagger tag and the requirements it covers (status per requirement is in
[docs/requirements/traceability.md](docs/requirements/traceability.md)). Only merged work is listed; the matrix
shows what is still open.

| Module (`backend/src/modules/`) | Swagger tag | Requirements |
|---|---|---|
| `auth` | Auth | ACC-01, ACC-04, ACC-05, ACC-06, ACC-08, ACC-19 |
| `users` | Users, Admin: accounts | ACC-07a, ACC-09, ACC-11, ACC-12, ACC-13, ACC-14 |
| `admin` | Admin: accounts, Admin: providers | ACC-15, ACC-16 |
| `audit` | Admin: audit log | GEN-07 |
| `moderation` | Admin: moderation, Reports | GEN-09, GEN-10 |
| `notifications` | notifications | GEN-01 |
| `reference` | Reference data | GEN-12, FLT-02 |
| `flights` | Airlines, Flights | FLT-01, FLT-03 to FLT-06, FLT-08, FLT-09, FLT-11, FLT-12, FLT-15, FLT-17, FLT-30 (status job) |
| `hotels` | Hotels, reviews | HTL-01 to HTL-06, HTL-08 to HTL-12, HTL-15, HTL-23, HTL-24 |
| `bookings` | flight-bookings, hotel-bookings, booking-policies, Admin: bookings | FLT-12, FLT-19, FLT-21 to FLT-23, FLT-25, FLT-26, FLT-29, HTL-16, HTL-18, HTL-20 to HTL-23, ACC-17, PAY-02, GEN-11 (lifecycle job) |
| `payments` | payments, refunds | PAY-01, PAY-03 |
| `currency` | currency | ITN-18 (daily rates job), PAY-04 |
| `itineraries` | Itineraries | ITN-01, ITN-03, ITN-05, ITN-07 to ITN-10, ITN-12, ITN-20, ITN-21, ITN-25, ITN-26 |
| `budgets` | Budgets | ITN-14, ITN-16, ITN-18 |
| `blog` | Blog | BLG-01 to BLG-10, BLG-12 |
| `uploads` | (inside Airlines, Hotels, Itineraries and Blog) | GEN-08 |
| `health`, `diagnostics` | Health, Diagnostics (dev only) | TRVL-128, GEN-02, GEN-05, GEN-13 |

## Quality gate

Run this in `backend/` before opening a pull request. These are the project's quality checks:

```bash
npm run verify    # prettier, eslint (0 warnings), tsc, unit + e2e tests, build, Swagger contract, architecture rules
npm run openapi:export   # after an endpoint or DTO change: keeps docs/api/openapi.json in step with the code
```

And in `frontend/`:

```bash
npm run format:check && npm run lint && npm run typecheck && npm run test:cov
BACKEND_URL=http://127.0.0.1:3100 npm run build && npm run test:e2e   # browser tests against the real API
```

`npm run test:e2e` starts the API itself (`backend/`: `npm run e2e:server`, an in-memory MongoDB seeded with the
reference and demo data) and `next start`; run `npx playwright install chromium` once first.

## MongoDB Atlas

The database is a shared Atlas cluster (a replica set, so the transactions behind bookings and payments work). Put your own `MONGODB_URI` in `backend/.env` (gitignored; never commit it or paste it into chat, issues or AI tools, brief section 11.2d). From `backend/`, `npm run db:check` should report `writable: yes` and `transactions: supported`, and `GET /api/health` should return `{"status":"ok","db":"up",...}`.

| Symptom | Fix |
|---|---|
| `Invalid environment configuration` at startup | The message names the missing or malformed variable; compare with `.env.example` |
| `querySrv ENOTFOUND` / timeout | Your IP is not on the Atlas access list, or a VPN/firewall blocks port 27017 |
| `bad auth : authentication failed` | Wrong database user or password (URL-encode special characters in the password) |
| `transactions: NOT supported` | You are pointing at a standalone local MongoDB; use the Atlas URI |

## Workflow

Branch from the latest `develop` as `feature/<REQ-ID>-<desc>` (or `fix/`, `docs/`), write Conventional Commits that cite the requirement ID, open a PR into `develop` with the requirement IDs and how to test, and get the team leader's review before merging (brief section 10). Log every AI-assisted change in `AI_PROMPTS.txt` (brief section 11).
