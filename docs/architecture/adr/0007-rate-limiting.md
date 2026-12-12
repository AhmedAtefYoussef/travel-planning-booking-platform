# ADR-0007: Per-IP rate limiting

- Status: Accepted (Milestone 1 hardening, TRVL-183).
- Requirements: GEN-13 (backend-enforced security), ACC-05 (login lockout), PAY-01 (Stripe payments).

## Context
ACC-05 locks one account after 5 wrong passwords, but nothing stopped one client from trying a password
against many accounts, from creating accounts in bulk, or from calling Stripe through `POST /api/payments`
in a loop. Every other route was unlimited too.

## Decision
- **`@nestjs/throttler` runs as the first global guard** (`CommonModule`), before authentication, so a flood
  is refused before any token check or database query. Limits are per client IP and per endpoint, over a
  one-minute window (`common/security/rate-limit.ts`):

  | Endpoint | Limit per IP per minute |
  |---|---|
  | `POST /api/auth/login`, `POST /api/auth/register` | 10 each |
  | `POST /api/payments`, `POST /api/payments/:id/retry` | 20 each |
  | `POST /api/payments/webhook`, `GET /api/health` | none (Stripe and uptime probes) |
  | every other route | 120 |

- **IPv6 clients count by their /64 prefix** (`RateLimitGuard`, `common/security/rate-limit.guard.ts`). One
  IPv6 client usually owns a whole /64 and could take a fresh address per request. IPv4-mapped addresses
  (`::ffff:203.0.113.7`) count as the plain IPv4 address.
- **Guessing one account's password is ACC-05's job**, not the rate limit's: the lockout counts per account
  whatever the address, so no extra limit keyed on the email is added.
- **A refused request answers 429 `TOO_MANY_REQUESTS`** in the standard error body (GEN-02), with a
  `Retry-After` header of at most 60 seconds.
- **`RATE_LIMIT_ENABLED`**: unset means on everywhere except `NODE_ENV=test`, because the e2e suites log in
  many times a minute from one address. `test/rate-limit.e2e-spec.ts` turns it on for its own app.
- **`TRUST_PROXY`**: which sources may report the client's address in `X-Forwarded-For`. Unset or `0` ignores
  the header, so a client cannot pick a fresh address by sending it. A number trusts that many proxies in
  front of the API. A comma-separated list trusts only those sources (`loopback`, `linklocal`, `uniquelocal`,
  an IP or a CIDR range, for example `loopback,10.0.0.0/8`); this is the safer form, because a client that can
  reach the API directly is not on the list, so its header is ignored. Express then takes the first address
  from the right that is not trusted.
- **The Next.js server is one of those sources.** The browser reaches the API through Next.js (the `/api`
  rewrite, and the server-side calls of `serverApi` and `proxy.ts`), so without this every visitor of a
  deployment would share one bucket: 10 logins a minute and 120 session lookups a minute for the whole site.
  The rewrite already passes `X-Forwarded-For` on as received; `serverApi` and `proxy.ts` now do the same
  (`shared/api/forwarded-for.ts`). Next.js does not add the socket address itself, so a real visitor address
  needs an edge in front of Next.js (a load balancer or the host) that writes it; with none, the calls count
  as the Next.js server's own, as before.
- **Setting it is a deployment decision.** List the address of the Next.js server (or its network) in
  `TRUST_PROXY`; do not list networks that clients can reach directly.

## Consequences
- Counters live in memory, per API process. One instance is all Milestone 1 runs; several instances behind a
  load balancer would each allow the full limit, and would need a shared store (Redis) instead.
- A live Swagger demo stays far below 10 logins a minute. A class demo where everyone shares one NAT address
  could reach it; set `RATE_LIMIT_ENABLED=false` for that session rather than raising the limits.
