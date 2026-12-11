# End-to-end audit: requirements, repository and live behaviour (2026-12-11)

Audited `develop` at `dd7ce84` against the brief (`Project Description.md`), the workbook
(`Final_ SP1_Reviewed_Requirements.xlsx`: 104 mandatory + 11 bonus) and the mock data. Backend and frontend were
run locally on an **isolated in-memory MongoDB** (never the shared Atlas cluster) with the seeded demo data.
Payments were later run with the project's Stripe and FX test keys (see "Payment lifecycle").

## Verdict

No blocking defect found. Mandatory requirements are implemented and covered by automated tests. Only minor findings
are listed below. **"Full compliance" is not claimed for anything in the
"Not verified" section.**

## Method and evidence

| Check | Result |
|---|---|
| Workbook IDs vs `requirements.json` vs `traceability.md` | 115 = 115 = 115, identical sets |
| Backend `lint:ci`, `typecheck` | clean |
| Backend unit tests with coverage | 1,763 passed (130 suites) |
| Backend e2e (in-memory replica set) | 1,516 passed (99 suites) |
| Frontend `lint`, `typecheck`, vitest | clean, exit 0 |
| Frontend production `next build` | passes |
| Playwright full-stack suite (`frontend/e2e`, as in CI job `fullstack-e2e`) | 43 passed |
| Swagger UI (`/api/docs`) | renders; operation summaries start with requirement IDs |
| Live API scenarios (scripts, cookie auth) | 34 + 17 checks passed; the 1 failure (GEN-10) was a test error, see finding 1 |
| Live UI (built-in browser, dev server) | login, search, checkout, bookings, role routing, validation, responsive layout |

Live API checks covered: ACC-01/04/05/06/09/11/16/18/19, FLT-02/11/12/15/17/22/26/29, PAY-01 (unsigned webhook
rejected), PAY-02 (payment blocked until policies accepted), HTL-11/12/15/16/18/22/23, ITN-01/05/18/20, BLG-01/05/06/08/09,
GEN-07/09/13. Concurrency: 8 parallel holds on one hotel room gave exactly one success and seven 409s.

## Findings

| # | Sev | Requirement | Finding | Evidence |
|---|---|---|---|---|
| 1 | ~~Medium~~ withdrawn | GEN-10 | **Withdrawn after review.** The live check probed only the public `GET /api/posts/:id`, which correctly answers 404 for hidden posts. Hidden content is reachable by its author through `GET /api/posts/mine/:id` (and `/mine/:id/comments`) and by admins through `GET /api/admin/content/:type/:id` (commit 6b8cdda); both are covered by e2e tests (`admin-moderation.e2e-spec.ts`) and the frontend uses them. The requirement is met by design. | code + e2e review |
| 2 | Low, **fixed on `feature/GEN-14-sitemap-robots`** | Brief §9 / SEO | No `sitemap.ts` or `robots.ts` (now added; sitemap lists public pages, published posts and public itineraries, verified on a production build). Rendering strategies are otherwise in place: blog post, author page and public itinerary use `'use cache'` + `cacheLife` (the correct mechanism with `cacheComponents: true`) and `generateStaticParams`; all detail pages export `generateMetadata`. | static review, `next.config.ts` |
| 3 | Low, **fixed on `feature/GEN-14-sitemap-robots`** | BLG-02 / BLG-12 / ITN-21 | Unknown blog, author and itinerary ids returned HTTP 200 (soft 404), also on the production build. `proxy.ts` now checks them like flights and hotels: unknown or malformed ids give a real 404, existing ones 200 (verified on a production build). Trade-off: each view of these cached pages adds one cheap API existence check. | live UI + prod build |
| 4 | Low | PAY-01 | When Stripe rejects a request (seen with placeholder keys), the API answers 500 and the UI shows a retryable error; 502/503 would describe it better. With real test keys the flow works. | live UI |
| 5 | Info, **GEN-03 fixed** | Docs | `traceability.md`: GEN-03 is now `Done` (every delete/cancel handler sits in a component using `ConfirmDialog`). GEN-04, GEN-14, GEN-15 and GEN-17 stay `Partial`: completeness of subjective UI requirements could not be verified. | static review |
| 6 | Info | Design decision | A user can hold at most 3 pending flight bookings (409 with a clear message). Not in the workbook; keep and mention it at evaluation. | live UI/API |
| 7 | Info | Console | Next dev diagnostics on `/checkout/[kind]` and `/checkout/[kind]/[bookingId]` ("uncached data / params outside Suspense"). Dev-mode notices only; the production build passes. Guest pages also log expected 401s from `/auth/me`. | live UI |

Verified-good behaviours worth citing: generic login error identical for unknown and known email; lockout returns a
distinct `ACCOUNT_LOCKED` 403; cookies are httpOnly + SameSite with no token in any response body; no
`localStorage`/`sessionStorage` use in the frontend; role routes return 404 for the wrong role (traveller on `/admin`,
airline moderator on `/moderator/hotel`); field-level validation and bag limits on checkout; local airport times shown
with GMT offsets (GEN-06); price total $250 + $40 bag = $290 computed correctly; hold timer and policy checkbox gate
payment; admin suspend invalidates the live session; a report can be filed once per item.

## Payment lifecycle (added after authorisation to use the Stripe and FX test keys)

Run on an isolated in-memory database with the project's Stripe **test** keys, `stripe listen` forwarding webhooks, and
the background jobs enabled (`NODE_ENV=development`; with `NODE_ENV=test` the refund and hold-expiry jobs do not run).

| Area | Result |
|---|---|
| Flight: hold, policies, declined card, retry, 4242 card | booking stays Pending after the decline; Confirmed only after the webhook; unique reference; e-ticket PDF; confirmation notification; cannot pay twice (21/21) |
| ACC-12 | deactivation blocked while a Confirmed booking is upcoming |
| FLT-26 / PAY-03 | user cancel: seat returned, refund created (100%), refund reaches REFUNDED via webhook, cancel/refund notification, second cancel rejected |
| FLT-06 | airline cancels the flight: booking Cancelled, 100% refund reaches REFUNDED, flight hidden from search |
| Hotel (HTL-16/17/18/20/21/22) | 2-room hold with correct total, overlap by one night rejected (409), Confirmed via webhook, listed as Upcoming, visible to the hotel moderator, cancel releases rooms, refund REFUNDED; review blocked before Completed (20/20 with FLT-06) |
| Hold expiry (FLT-22, HTL-18, PAY-01) | after 10 min both holds become Expired, seats and rooms are released, the PaymentIntent is cancelled in Stripe, an expired booking cannot be paid (6/6) |
| UI (Stripe Elements, test card) | paid in the real card form: "Booking confirmed" with reference; cancel dialog shows refund amount and tier; booking page then shows Cancelled and refund Pending |
| ITN-18 (real FXRatesAPI) | mixed USD/EGP budget converts to USD, EUR and EGP consistently; rate date shown; user preferred currency is the default; invalid code gives 400; with no rates the API gives a clean 503 |
| GEN-08 uploads | PNG accepted; GIF, PNG-labelled non-image, over 5 MB, 6 files in one request and a 6th image on a post all rejected |

Notes: the dev-mode startup exchange-rate refresh logged a failure only because the e2e launcher seeds currencies after
the app starts; refreshing after seeding succeeded. A secret key was echoed once into the session output by a test-script
error dump (test-mode key only); rotate it if that transcript is shared.

## Not verified (no live evidence in this audit)

- HTL-23 (review after a Completed stay) and the Completed transition: needs a stay whose check-out has passed; covered
  only by the backend unit/e2e suites.
- Partial refund tiers (50%/25%) live: demo flights and rooms are in 2028, so only the 100% tier was exercised live; tier
  selection is covered by unit/e2e tests.
- FLT-05 passenger notification on a time change, ACC-15 provider-deactivation notifications, and the full itinerary
  editor, blog editor, notification centre and admin/moderator CRUD forms were exercised only through the Playwright
  suite and unit tests, not by hand.
- E-ticket download after the 15-minute access token expires: the link is a plain `<a href>` again (the blob-download fix
  was reverted by #309); the proxy redirects page navigations to `/session/refresh` but `/api/...` file links were not
  tested with an expired token.
- Production-build behaviour of the blog/author/itinerary not-found pages (finding 3).
- Bonus features: all 11 are **Not started** per the matrix (ACC-02, ACC-07, GEN-01-B, FLT-27, FLT-28, HTL-26, ITN-27,
  ITN-28, BLG-13, BON-01, BON-02). Allowed by the brief; they do not replace mandatory work.

## Repository, workflows and CI

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | PR and push to `develop`/`main`, manual | path-filtered jobs: `backend-quality` (prettier, ESLint 0 warnings, typecheck, double build), `backend-test` (unit with coverage thresholds, e2e on in-memory replica set), `openapi-contract` (generate and check Swagger: requirement IDs, error responses, paging), `architecture` (dependency rules), `frontend`, `fullstack-e2e` (Playwright against real API), `workflow-lint` |
| `security.yml` | PR, push, weekly cron, manual | secrets scan, dependency audit, dependency review, CodeQL |
| `pr-governance.yml` | PR | PR title/description rules, requirement IDs, traceability row updated when module code changes, size label |
| `mergeability.yml` | push, PR, manual | checks branches merge cleanly |
| `jira-sync.yml` | PR | syncs PR state to Jira |
| `release.yml` | push, manual | release preview and publish |
| `stale-branches.yml` | daily cron | reports stale branches |

Other repo conventions present: Husky + commitlint (Conventional Commits), lint-staged, `.gitleaks.toml`, `.env.example`,
`AI_PROMPTS.txt`, `CONTRIBUTING.md`, `SECURITY.md`, ADRs under `docs/architecture`, committed `docs/api/openapi.json`
from which the frontend generates its API types. 1,283 commits on the repository.
