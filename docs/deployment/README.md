# Deployment: Vercel (frontend) and Render (API)

Vercel serves the Next.js app. The NestJS API needs a host that runs a Node server with a disk: it saves
uploads under `UPLOAD_DIR` and runs the lifecycle job every minute, neither of which fits Vercel functions.
`render.yaml` describes the API as a Render Blueprint; Railway works the same way with a volume.

Order matters because each side needs the other's URL.

1. **API on Render.** New > Blueprint > this repository. Fill the `sync: false` values: `MONGODB_URI` (Atlas,
   with the Render egress addresses allowed in Atlas network access), `STRIPE_SECRET_KEY` (test key),
   `FX_API_KEY`, `ADMIN_SEED_EMAIL` and `ADMIN_SEED_PASSWORD`. Leave `CORS_ORIGINS`, `APP_URL` and
   `STRIPE_WEBHOOK_SECRET` for step 3. Note the service URL (`https://travel-platform-api.onrender.com`).
   Check `<url>/api/health`.
2. **Frontend on Vercel.** Import the repository, set the root directory to `frontend`, and set:
   `BACKEND_URL` (the Render URL), `SITE_URL` (the Vercel URL, `https://<project>.vercel.app` or your domain),
   `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (the `pk_test_` key of the same Stripe account) and
   `NEXT_PUBLIC_PLATFORM_CURRENCY=USD`. `BACKEND_URL` and `SITE_URL` are read at build time, so redeploy after
   changing them.
3. **Back to Render.** Set `CORS_ORIGINS` and `APP_URL` to the Vercel origin. In the Stripe dashboard (test
   mode) add the endpoint `<render url>/api/payments/webhook` for `payment_intent.succeeded`,
   `payment_intent.payment_failed` and `payment_intent.canceled`, and put its signing secret in
   `STRIPE_WEBHOOK_SECRET`. Redeploy.
4. **Smoke test.** Open the Vercel URL, register, log in, search a flight and a hotel, and open `/admin`
   with the seeded admin.

## Settings worth knowing

- `NODE_ENV=production` makes the API refuse to start with `COOKIE_SECURE=false`, `AUTH_STUB=true` or a `JWT_SECRET` under 32
  characters. Swagger is off unless `SWAGGER_ENABLED=true`.
- `TRUST_PROXY=2` counts Render's load balancer and Vercel's rewrite. A count is the only option here because
  Vercel's outgoing addresses are not fixed. The cost: a client that calls the Render URL directly can put a
  forged address first in `X-Forwarded-For` and dodge its own per-IP limit. Cookies and all data access still
  need a login, so this weakens only the rate limit. To close it, put the API behind a private network or a
  check that only Vercel may reach it.
- Email: with `SMTP_HOST` unset no mail is sent (verification and reset links are only logged). Set the
  `SMTP_*` values and `MAIL_FROM` to enable it.
- The database is the shared Atlas cluster the team uses; a public site writes to it. Use a separate database
  or cluster for a real deployment.
- A new, empty database needs `npm run seed` once (reference data and the admin account), run from a checkout with
  `MONGODB_URI` pointing at it. The shared Atlas cluster is already seeded.
