# Deployment on Vercel (two projects, no card)

Both halves run on Vercel's free Hobby plan: `frontend/` (Next.js) and `backend/` (NestJS, as one Vercel
Function). MongoDB stays on Atlas and payments on Stripe test mode.

## What changes on a serverless host

- **Uploads.** There is no persistent disk, so `UPLOAD_STORAGE=mongo` keeps the images in the
  `uploaded_images` collection. The URLs are the same (`/uploads/<folder>/<uuid>.<ext>`), served by the API
  with a one-year immutable cache. A request body is limited to 4.5 MB on Vercel, so a batch of photos
  larger than that is refused by the platform before the 5 MB per-file rule applies.
- **Background jobs** (hold expiry, Completed status, flight status, payment clean-up, emails, exchange
  rates). Timers do not survive between requests, so with `VERCEL` set each request starts the jobs that are
  due (at most every 10 s per instance, after the response), and `backend/vercel.json` adds a daily cron on
  `GET /api/internal/jobs/run` as a backstop (Hobby allows one run a day). With no traffic nothing runs: an
  expired hold is cleared by the next visitor's request, not on the minute. `CRON_SECRET` must be set, or the
  endpoint answers 401.
- **Rate limits** count visitors by `X-Forwarded-For`. Vercel replaces that header with the address it saw, so
  `TRUST_PROXY=1` is used. Measured on the live deployment: requests with different forged `X-Forwarded-For`
  values shared one counter, and the counter was the same whether the request came straight to the API or
  through the frontend's `/api` rewrite, so a forged header cannot dodge a limit.

## Order

1. Create both projects (`backend` and `frontend` as root directories, no Git connection needed) and note
   their production URLs.
2. API environment (production): `NODE_ENV=production`, `COOKIE_SECURE=true`, `AUTH_STUB=false`,
   `UPLOAD_STORAGE=mongo`, `UPLOAD_DIR=/tmp/uploads`, `TRUST_PROXY=1`, `PLATFORM_CURRENCY=EGP` (the final evaluation currency),
   `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `SESSION_IDLE_MINUTES`, `FX_API_BASE_URL`, `CORS_ORIGINS` and `APP_URL`
   (the frontend origin), and the secrets `MONGODB_URI`, `JWT_SECRET`, `CRON_SECRET`, `STRIPE_SECRET_KEY`,
   `STRIPE_WEBHOOK_SECRET`, `FX_API_KEY`, `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD`.
   `docs/deployment/set-vercel-env.ps1` sets them from `backend/.env` plus the origins you pass.
3. Frontend environment: `BACKEND_URL` (the API origin), `SITE_URL` (the frontend origin),
   `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_PLATFORM_CURRENCY`. `BACKEND_URL` and `SITE_URL` are
   read at build time, so redeploy after changing them.
4. Stripe dashboard (test mode): add the endpoint `<API origin>/api/payments/webhook` for
   `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`, `refund.created`,
   `refund.updated` and `refund.failed` (refund status, PAY-03), and put its
   signing secret in the API's `STRIPE_WEBHOOK_SECRET`, then redeploy the API.
5. Atlas network access must allow the API: Vercel functions have no fixed addresses, so `0.0.0.0/0`.
   Protect the cluster with a strong database password and a database user limited to this database.

## Also worth knowing

- **Deploying.** Run `vercel deploy --prod` from `backend/` for the API (its `.vercelignore` leaves out `.env*`),
  and from the repository root for the frontend: that project's Root Directory is `frontend`, so a deploy from
  `frontend/` fails. The root `.vercelignore` uploads only `frontend/` and `docs/api/openapi.json` (the build
  generates its API types from it), so no environment file such as `backend/.env` is sent to Vercel.
- `NODE_ENV=production` makes the API refuse `COOKIE_SECURE=false`, `AUTH_STUB=true` or a `JWT_SECRET` under 32
  characters. Swagger is off unless `SWAGGER_ENABLED=true`.
- Email: with `SMTP_HOST` unset no mail is sent (links are only logged). The live API sends through an
  [Ethereal](https://ethereal.email) test inbox, which catches every email and delivers none (the Seed List's
  BON-MAIL row). Its `SMTP_*` values and `MAIL_FROM` are set on the API project only. The credentials, including
  the web-inbox login, are kept in `backend/.env.ethereal`, which git ignores. Do not copy them into `backend/.env`:
  with SMTP on, new registrations must verify their email before booking (ACC-02), and `seed:eval` does not.
  Emails sent after the response (verification, password reset, moderator invitation) use `runInBackground`, so
  Vercel keeps the function alive until they are sent.
- The database is the shared Atlas cluster the team uses; a public site writes to it. Use a separate database
  for a real deployment.
- A new, empty database needs `npm run seed` once (reference data and the admin account).
- The Hobby plan is for personal, non-commercial use.
