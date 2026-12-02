# Milestone 2 black-box API verification

Run 2026-12-02 against `develop` @ b7f2281, built backend on an in-memory MongoDB replica set, reference + demo seed, **real cookie auth (`AUTH_STUB=false`)**, one forwarded IP per actor (`TRUST_PROXY=1`) so per-IP rate limits apply per actor.

**Result: 91 / 94 cases pass.** The 3 failures are the known gaps from the audit, each with a fix proposed (D3, D6, D7). The existing suites also pass on the same commit: backend unit 1601, backend e2e 1389, frontend 249.

## Defects

| #   | Requirement | Case                                                    | Expected | Actual | Fix                                                     |
| --- | ----------- | ------------------------------------------------------- | -------- | ------ | ------------------------------------------------------- |
| 1   | GEN-12      | GET /api/attractions?cityId=cairo (D3 gap)              | 200      | 404    | D3: add GET /api/attractions?cityId=                    |
| 2   | ACC-19      | state-changing request from foreign Origin refused (D7) | 403      | 201    | D7: Origin-check middleware + ADR                       |
| 3   | ACC-05      | /auth/refresh rate limited at 30/min (D6)               | true     | false  | D6: RefreshRateLimit (30/min) + Mongo throttler storage |

## Coverage matrix (requirement × category, pass/total)

| Requirement | happy | invalid | boundary | authz | concurrency | security |
| ----------- | ----- | ------- | -------- | ----- | ----------- | -------- |
| ACC-01      | 1/1   | 3/3     | 2/2      |       |             |          |
| ACC-04      | 2/2   |         |          | 1/1   |             |          |
| ACC-05      |       |         | 2/2      |       |             | 0/1      |
| ACC-06      | 1/1   |         |          | 1/1   |             |          |
| ACC-11      |       |         |          | 3/3   |             |          |
| ACC-14      | 1/1   |         |          | 2/2   |             |          |
| ACC-17      |       |         |          | 1/1   |             |          |
| ACC-18      |       |         |          | 1/1   |             |          |
| ACC-19      |       |         |          |       |             | 2/3      |
| BLG-01      | 1/1   |         |          |       |             |          |
| BLG-02      |       |         |          | 1/1   |             |          |
| BLG-04      |       |         |          | 2/2   |             |          |
| BLG-05      |       |         | 2/2      | 1/1   |             |          |
| BLG-06      | 1/1   |         | 1/1      |       |             |          |
| BLG-08      |       |         | 3/3      |       |             |          |
| FLT-01      |       |         |          | 1/1   |             |          |
| FLT-05      |       |         |          | 1/1   |             |          |
| FLT-11      | 1/1   | 1/1     |          |       |             |          |
| FLT-12      |       | 3/3     |          |       |             |          |
| FLT-15      |       | 1/1     |          |       |             |          |
| FLT-17      | 1/1   |         |          |       |             |          |
| FLT-22      | 1/1   |         | 1/1      | 1/1   |             |          |
| FLT-23      |       | 1/1     |          |       |             |          |
| FLT-25      | 1/1   |         |          |       |             |          |
| FLT-29      | 1/1   |         |          | 2/2   |             |          |
| GEN-05      | 1/1   | 1/1     | 2/2      |       |             |          |
| GEN-07      | 1/1   |         |          | 1/1   |             |          |
| GEN-09      | 1/1   |         |          |       |             |          |
| GEN-12      | 0/1   |         |          |       |             |          |
| GEN-13      |       | 3/3     |          |       |             |          |
| HTL-01      |       |         |          | 1/1   |             |          |
| HTL-11      | 1/1   | 1/1     |          |       |             |          |
| HTL-12      |       |         | 2/2      |       |             |          |
| HTL-15      | 1/1   |         |          |       |             |          |
| HTL-16      |       | 2/2     |          |       |             |          |
| HTL-18      |       |         |          |       | 2/2         |          |
| HTL-22      | 1/1   |         |          | 1/1   |             |          |
| ITN-01      |       | 1/1     | 2/2      | 1/1   |             |          |
| ITN-03      |       |         |          | 2/2   |             |          |
| ITN-05      | 1/1   |         | 1/1      |       |             |          |
| ITN-18      | 1/1   | 1/1     |          |       |             |          |
| ITN-20      | 1/1   |         |          |       |             |          |
| ITN-21      | 2/2   |         |          | 1/1   |             |          |
| PAY-01      |       | 1/1     |          |       |             |          |
| PAY-02      | 1/1   |         |          | 1/1   |             |          |

## All cases

| Result   | Requirement | Category    | Case                                                                      | Expected        | Actual          | Note                                                                                                   |
| -------- | ----------- | ----------- | ------------------------------------------------------------------------- | --------------- | --------------- | ------------------------------------------------------------------------------------------------------ |
| PASS     | ACC-01      | happy       | register valid user                                                       | 201             | 201             |                                                                                                        |
| PASS     | ACC-01      | invalid     | register duplicate email                                                  | 409             | 409             | EMAIL_ALREADY_REGISTERED This email is already registered                                              |
| PASS     | ACC-01      | boundary    | password 7 chars rejected                                                 | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ACC-01      | boundary    | password 8 chars letter+digit accepted                                    | 201             | 201             |                                                                                                        |
| PASS     | ACC-01      | invalid     | password without digit rejected                                           | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ACC-01      | invalid     | consent not given rejected                                                | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | GEN-13      | invalid     | unknown field rejected (forbidNonWhitelisted)                             | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ACC-18      | authz       | no admin self-registration via role field                                 | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | GEN-13      | invalid     | malformed JSON gives 400                                                  | 400             | 400             | BAD_REQUEST Malformed JSON request body                                                                |
| PASS     | ACC-04      | happy       | login valid                                                               | 200,201         | 200             |                                                                                                        |
| PASS     | ACC-19      | security    | auth cookies are HttpOnly                                                 | true            | true            |                                                                                                        |
| PASS     | ACC-19      | security    | auth cookies are SameSite                                                 | true            | true            |                                                                                                        |
| PASS     | ACC-04      | happy       | GET /auth/me with cookie                                                  | 200             | 200             |                                                                                                        |
| PASS     | ACC-04      | authz       | GET /auth/me as guest                                                     | 401             | 401             | UNAUTHENTICATED Authentication required                                                                |
| PASS     | ACC-06      | happy       | logout                                                                    | 200,204         | 204             |                                                                                                        |
| PASS     | ACC-06      | authz       | me after logout                                                           | 401             | 401             | UNAUTHENTICATED Authentication required                                                                |
| PASS     | ACC-05      | boundary    | 6th attempt with correct password after 5 failures is locked              | true            | true            | 403 ACCOUNT_LOCKED                                                                                     |
| PASS     | ACC-05      | boundary    | 4 failures then correct password still logs in                            | 200,201         | 200             |                                                                                                        |
| PASS     | ACC-11      | authz       | guest lists flight bookings                                               | 401             | 401             | UNAUTHENTICATED Authentication required                                                                |
| PASS     | ACC-14      | authz       | user lists admin accounts                                                 | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | ACC-14      | authz       | airline moderator lists admin accounts                                    | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | ACC-14      | happy       | admin lists accounts                                                      | 200             | 200             |                                                                                                        |
| PASS     | GEN-07      | authz       | user reads audit logs                                                     | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | GEN-07      | happy       | admin reads audit logs                                                    | 200             | 200             |                                                                                                        |
| PASS     | ACC-17      | authz       | hotel moderator reads admin bookings                                      | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | FLT-11      | happy       | search CAI→LHR one-way (guest)                                            | 200             | 200             |                                                                                                        |
| PASS     | FLT-12      | invalid     | search with infants > adults                                              | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | FLT-12      | invalid     | search with 0 adults                                                      | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | FLT-11      | invalid     | search unknown airport                                                    | 400,404,200     | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | GEN-13      | invalid     | search with malformed date                                                | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | FLT-15      | invalid     | min price above max price                                                 | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | FLT-17      | happy       | flight details (guest)                                                    | 200             | 200             |                                                                                                        |
| PASS     | FLT-29      | authz       | hotel moderator reads flight bookings                                     | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | FLT-29      | authz       | user reads flight passenger export                                        | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | FLT-29      | happy       | airline moderator reads own flight bookings                               | 200             | 200             |                                                                                                        |
| PASS     | FLT-05      | authz       | hotel moderator edits flight                                              | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | FLT-01      | authz       | user edits airline profile                                                | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | FLT-22      | happy       | alice holds 1 seat                                                        | 201             | 201             |                                                                                                        |
| PASS     | FLT-12      | invalid     | hold with infant and no adult                                             | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | FLT-22      | authz       | guest holds a seat                                                        | 401             | 401             | UNAUTHENTICATED Authentication required                                                                |
| PASS     | FLT-25      | happy       | alice reads her booking                                                   | 200             | 200             |                                                                                                        |
| PASS     | ACC-11      | authz       | bob reads alice's booking                                                 | 403,404         | 404             | NOT_FOUND Booking not found                                                                            |
| PASS     | ACC-11      | authz       | bob cancels alice's booking                                               | 403,404         | 404             | NOT_FOUND Booking not found                                                                            |
| PASS     | PAY-02      | authz       | bob reads alice's booking policies                                        | 403,404         | 404             | NOT_FOUND Booking not found                                                                            |
| PASS     | PAY-02      | happy       | alice reads policies                                                      | 200             | 200             |                                                                                                        |
| PASS     | FLT-23      | invalid     | e-ticket of unpaid booking                                                | 404,409,400     | 409             | BOOKING_NOT_CONFIRMED This booking is PENDING_PAYMENT; an e-ticket exists only once it is confirmed    |
| PASS     | PAY-01      | invalid     | pay before accepting policies                                             | 400,409         | 409             | POLICIES_NOT_ACCEPTED Accept the provider's policies first: POST /api/bookings/flight/6b1017c59f3e1e43 |
| PASS     | FLT-22      | boundary    | 4th concurrent unpaid hold per user refused (MAX_UNPAID_HOLDS_PER_USER=3) | 201,201,201,4xx | 201,201,201,409 |                                                                                                        |
| PASS     | HTL-11      | happy       | hotel search Cairo (guest)                                                | 200             | 200             |                                                                                                        |
| PASS     | HTL-11      | invalid     | checkout before checkin                                                   | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | HTL-12      | boundary    | minRating 0 rejected                                                      | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | HTL-12      | boundary    | minRating 5 accepted                                                      | 200             | 200             |                                                                                                        |
| PASS     | HTL-22      | authz       | airline moderator reads hotel reservations                                | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | HTL-22      | happy       | hotel moderator reads own reservations                                    | 200             | 200             |                                                                                                        |
| PASS     | HTL-01      | authz       | user edits hotel                                                          | 403             | 403             | FORBIDDEN You do not have permission to perform this action                                            |
| PASS     | HTL-15      | happy       | available rooms                                                           | 200             | 200             |                                                                                                        |
| PASS     | HTL-18      | concurrency | 6 parallel holds on the same room/nights: exactly one succeeds            | 1               | 1               | 409,409,409,409,409,201                                                                                |
| PASS     | HTL-18      | concurrency | overlapping stay on a held room refused                                   | true            | true            | 409                                                                                                    |
| PASS     | HTL-16      | invalid     | child age 18 rejected                                                     | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | HTL-16      | invalid     | 0 adults rejected                                                         | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ITN-01      | boundary    | title 100 chars accepted                                                  | 201             | 201             |                                                                                                        |
| PASS     | ITN-01      | boundary    | title 101 chars rejected                                                  | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ITN-01      | invalid     | unknown country code rejected                                             | 400,404         | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ITN-03      | authz       | bob reads alice's private itinerary                                       | 403,404         | 404             | NOT_FOUND Itinerary not found                                                                          |
| PASS     | ITN-03      | authz       | guest reads private itinerary via public route                            | 403,404         | 404             | NOT_FOUND Itinerary not found                                                                          |
| PASS     | ITN-01      | authz       | bob deletes alice's itinerary                                             | 403,404         | 404             | NOT_FOUND Itinerary not found                                                                          |
| PASS     | ITN-21      | authz       | bob clones a private itinerary                                            | 403,404         | 404             | NOT_FOUND Itinerary not found                                                                          |
| PASS     | ITN-05      | happy       | add day                                                                   | 201             | 201             |                                                                                                        |
| PASS     | ITN-18      | happy       | budget summary                                                            | 200             | 200             |                                                                                                        |
| PASS     | ITN-18      | invalid     | budget summary in invalid currency                                        | 400,422         | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | ITN-20      | happy       | make public                                                               | 200             | 200             |                                                                                                        |
| PASS     | ITN-21      | happy       | guest reads public itinerary                                              | 200             | 200             |                                                                                                        |
| PASS     | ITN-21      | happy       | bob clones public itinerary                                               | 201             | 201             |                                                                                                        |
| PASS     | ITN-05      | boundary    | 61st day refused (max 60)                                                 | refused at 61   | refused at 61   |                                                                                                        |
| **FAIL** | GEN-12      | happy       | GET /api/attractions?cityId=cairo (D3 gap)                                | 200             | 404             | NOT_FOUND Cannot GET /api/attractions?cityId=cairo                                                     |
| PASS     | BLG-01      | happy       | create published post                                                     | 201             | 201             |                                                                                                        |
| PASS     | BLG-08      | boundary    | 6 tags rejected                                                           | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | BLG-08      | boundary    | tag of 31 chars rejected                                                  | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | BLG-08      | boundary    | 5 tags of 30 chars accepted                                               | 201             | 201             |                                                                                                        |
| PASS     | BLG-04      | authz       | bob edits alice's post                                                    | 403,404         | 403             | FORBIDDEN You can only change your own posts                                                           |
| PASS     | BLG-04      | authz       | bob deletes alice's post                                                  | 403,404         | 403             | FORBIDDEN You can only change your own posts                                                           |
| PASS     | BLG-05      | boundary    | comment of 500 chars accepted                                             | 201             | 201             |                                                                                                        |
| PASS     | BLG-05      | boundary    | comment of 501 chars rejected                                             | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | BLG-05      | authz       | guest comments                                                            | 401             | 401             | UNAUTHENTICATED Authentication required                                                                |
| PASS     | BLG-06      | happy       | bob likes post                                                            | 200,201,204     | 200             |                                                                                                        |
| PASS     | BLG-06      | boundary    | second like does not double-count                                         | true            | true            | second like 409, likeCount 1                                                                           |
| PASS     | GEN-09      | happy       | bob reports post                                                          | 201,200,400     | 201             |                                                                                                        |
| PASS     | BLG-02      | authz       | guest reads a draft                                                       | 403,404         | 404             | NOT_FOUND Post not found                                                                               |
| PASS     | GEN-05      | happy       | posts list paginated                                                      | 200             | 200             |                                                                                                        |
| PASS     | GEN-05      | boundary    | page size is 10                                                           | true            | true            | pageSize=10                                                                                            |
| PASS     | GEN-05      | boundary    | page=0 rejected                                                           | 400             | 400             | VALIDATION_FAILED Validation failed                                                                    |
| PASS     | GEN-05      | invalid     | limit param rejected                                                      | 400             | 400             | VALIDATION_FAILED Page size is fixed at 10; use the page parameter only (GEN-05)                       |
| **FAIL** | ACC-19      | security    | state-changing request from foreign Origin refused (D7)                   | 403             | 201             | gap until D7 lands                                                                                     |
| **FAIL** | ACC-05      | security    | /auth/refresh rate limited at 30/min (D6)                                 | true            | false           | gap until D6 lands                                                                                     |

## Notes

- **Concurrency:** 6 parallel hotel holds on one room and the same nights produce exactly one 201 and five 409s. An overlapping stay is then refused. Flight seat races are covered by the backend e2e `flight-hold` suite, which runs Promise.all over the last seat.
- **Error envelope:** every 4xx returned `{statusCode, error, code, message, path, timestamp}`; a missing field would have been noted per case.
- **Not covered here (covered by e2e):** Stripe confirmation via webhook, refunds, hold expiry timing, and image uploads.
- **Harness bug, not an app issue:** login sends a clearing cookie for the legacy `access_token` at `Path=/api` next to the real one at `Path=/`. Clients have to keep cookies by name and path, as browsers do.
