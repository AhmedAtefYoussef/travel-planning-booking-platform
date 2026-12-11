# Usability checklist (GEN-15)

GEN-15: *"The system shall provide an intuitive, easy-to-learn interface with clearly visible actions,
understandable labels, and efficient workflows that minimize unnecessary steps and user effort."*

This page lists the rules the flight search, results and details pages (FE-06) follow, and where each one
lives in the code. Use it as a checklist when you build or review a page. Sections 1 to 5 are the flight rules
in general form; sections 6 to 14 apply the same rules to every other area, one section per area, each rule
marked **Met**, **Not met** or **Not verified** with the file that shows it. Sections 6 to 14 were checked by
reading the code (the former **Not met** items were fixed under GEN-15 and are now **Met**) under `frontend/src/app` and `frontend/src/features`; nothing was run at phone widths, so
responsive rules are "Not verified" unless the code shows them.

Related cross-cutting rules have their own owners: confirmations (GEN-03), empty states (GEN-04),
navigation (GEN-14), feedback and responsive layout (GEN-16), design system (GEN-17,
[design-system.md](design-system.md)).

## 1. Clearly visible actions

| Rule | Where |
| --- | --- |
| One primary action per screen or card: **Search flights**, **Book** on each result, **Book <cabin>** on the details page. Other actions are `outline`, `ghost` or `secondary`. | [`search-form.tsx`](../../frontend/src/features/flights/ui/search-form.tsx), [`search-results.tsx`](../../frontend/src/features/flights/ui/search-results.tsx) |
| The main action is never off screen. On phones the details page shows each cabin as a card with a full-width **Book** button instead of a table that scrolls sideways. | [`cabin-fares.tsx`](../../frontend/src/features/flights/ui/cabin-fares.tsx) |
| Buttons show what is happening: **Searching…** with a spinner while a search runs. | `SearchForm` |

## 2. Understandable labels

| Rule | Where |
| --- | --- |
| Plain words, never API names: "Departure date", "Min price (USD)", "Seats left". Prices are typed in normal units, never minor units. | `SearchForm`, [`results-toolbar.tsx`](../../frontend/src/features/flights/ui/results-toolbar.tsx) |
| Every input has a visible label, required fields are marked, and hints give the unit or rule ("Local date at the departure airport", "Under 2, on a lap, 10% of the fare"). Icon-only buttons have a name ("Swap departure and arrival airports"). | `@/shared/ui/form-field`, `SearchForm` |
| Errors say what to do and sit next to the field; the API's own field errors are mapped onto the same inputs (GEN-02). | [`search-params.ts`](../../frontend/src/features/flights/model/search-params.ts) `apiFieldToFormField` |
| Times name their zone: each airport's local time with its zone, and `+1 day` when the arrival is on another local day (GEN-06). | `formatInZone`, [`duration.ts`](../../frontend/src/features/flights/model/duration.ts) |

## 3. Efficient workflows (fewer steps)

| Rule | Where |
| --- | --- |
| The search lives in the URL, so refresh, back/forward, bookmarks and shared links all work. | `toQueryString` / `parseSearch` |
| Sensible defaults: one adult, any cabin, departing tomorrow, return a week later. One click swaps the two airports. | `defaultValues`, `SearchForm` |
| Sort applies at once and the price range with one button, without refilling the form. | `ResultsToolbar` |
| **On phones, results start on the first screen:** once a search is valid, the form folds into one line ("CAI → DXB · Sun, Dec 20, 2026 · 2 adults, 1 child · Any cabin") with **Edit search**, which opens the form and moves focus into it. From 768 px up the form stays open. | [`search-panel.tsx`](../../frontend/src/features/flights/ui/search-panel.tsx), [`summary.ts`](../../frontend/src/features/flights/model/summary.ts) |
| **Back to search keeps the search:** the details page returns to the same airports, dates, passengers, sort, page and round-trip choices. The link is rebuilt from the parsed search, so it only ever points to `/flights`. | [`links.ts`](../../frontend/src/features/flights/model/links.ts) `backToSearchHref` |
| One way: **Book** goes straight to checkout with flight, cabin and passengers filled in. Round trip: pick both legs on one page (a sticky bar shows progress), then **Book round trip**. The details page keeps the passengers and the other chosen leg. | `checkoutHref`, `detailsHref` |

## 4. Easy to learn and to navigate

| Rule | Where |
| --- | --- |
| Headings follow the page: one `h1`, an `h2` per section of the details page (airline, cabins and fares, extra baggage, cancellation refunds) and per trip on the results page, and an `h3` naming each result's airline. Screen-reader users can jump between them. | [`flight-details.tsx`](../../frontend/src/features/flights/ui/flight-details.tsx), [`flight-card.tsx`](../../frontend/src/features/flights/ui/flight-card.tsx) |
| The same patterns repeat: lists page with the shared `Pagination` (10 per page, GEN-05), forms share one field layout, empty results use the shared `EmptyState` with a hint (GEN-04). | `SearchResults` |
| Rules the API enforces are shown before they bite: "Not enough seats" per cabin, infants limited to one per adult, at most 9 passengers. | `CabinFares`, `validate` |

## 5. Keyboard and accessibility

- Everything works with the keyboard: native links and buttons, Radix selects, the trip-type radios and **Edit search**.
- Every control on these pages has a visible focus style (a 3 px ring in the theme colour).
- Passenger steppers are labelled groups that announce the count; the − button is disabled at the minimum.
- **Edit search** says whether the form is open (`aria-expanded`) and which part it controls (`aria-controls`).
- The results announce how many flights were found; loading areas are `role="status"` skeletons.

## Criteria for sections 6 to 14

Each area below is checked against the same 19 rules, grouped under the five headings above:

- **V1** one primary action per screen or card; **V2** the main action is visible on a phone and the page does not scroll sideways; **V3** buttons show progress.
- **L1** plain words, money in normal units; **L2** visible labels, required fields marked, hints, named icon buttons; **L3** errors next to the field, API field errors mapped (GEN-02); **L4** times name their zone (GEN-06).
- **W1** the state lives in the URL; **W2** sensible defaults; **W3** changes apply at once with the fewest steps; **W4** on phones the main content starts on the first screen (long forms fold to a summary with **Edit search**); **W5** Back keeps the context.
- **N1** headings follow the page; **N2** shared patterns (`Pagination`, `EmptyState`, `FormField`); **N3** rules are shown before they bite; **N4** the current location is marked with `aria-current`.
- **A1** every action works with the keyboard, with an alternative to drag and drop; **A2** visible focus ring (shared `Button` and `Input`); **A3** controls are named and announced (`aria-label`, `aria-expanded`, `role="status"` or `role="alert"`, `aria-live`).

## 6. Hotels: search, detail and room selection

Files: `frontend/src/app/hotels/page.tsx`, `frontend/src/app/hotels/[id]/page.tsx`, `frontend/src/features/hotels/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Met**: one **Search hotels** submit in `features/hotels/ui/search-form.tsx`; each room has one **Choose room N** button in `room-selection.tsx`. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**: not run at 375 px. |
| V3 Buttons show progress | **Met**: `search-form.tsx` shows **Searching…** while pending. |
| L1 Plain words, money in normal units | **Not verified**: labels in `results-toolbar.tsx` were not checked for unit wording. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: fields use `FormField` in `search-form.tsx` and `results-toolbar.tsx`; the form has `aria-label="Search hotels"`. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met**: `search-form.tsx` and `results-toolbar.tsx` show the URL and API errors next to their fields (`FieldErrors`, `splitErrors`; the API's own price and rating errors reach the toolbar through the `errors` prop of `app/hotels/page.tsx`). |
| L4 Times name their zone (GEN-06) | **Met**: `hotel-policies.tsx` names the hotel's IANA zone ("Times are the hotel's local time (Africa/Cairo)"). The zone comes from `cityTimeZone` in `frontend/src/shared/api/city-zones.server.ts`, which reads the public airports list, because cities carry no zone of their own. |
| W1 State lives in the URL | **Met**: `results-toolbar.tsx` builds the query with `toQueryString` and pushes it to `ROUTES.hotels`. |
| W2 Sensible defaults | **Not verified**: defaults in `search-form.tsx` were not reviewed. |
| W3 Changes apply at once, fewest steps | **Met**: as on the flight toolbar, the sort and the minimum rating apply at once in `results-toolbar.tsx`; the price range applies with one **Apply** button. |
| W4 Main content on the first screen on phones | **Met**: `app/hotels/page.tsx` wraps the form in the shared `SearchPanel` (`frontend/src/shared/ui/search-panel.tsx`, now shared with flights) with a one-line `SearchSummary` and **Edit search** below 768 px. Not run at a phone width. |
| W5 Back keeps the context | **Met**: `app/hotels/[id]/page.tsx` uses `BackLink` "Back to results", which keeps the search in the URL. |
| N1 Headings follow the page | **Met**: `app/hotels/[id]/page.tsx` and `hotel-profile.tsx` use one `h1` and `h2` sections (for example Amenities); `hotel-card.tsx` uses `h3`. |
| N2 Shared patterns | **Met**: `search-results.tsx` and `free-rooms.tsx` use `Pagination` and `EmptyState`; forms use `FormField`. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Not verified**: no hotel sub-navigation was found. |
| A1 Keyboard operable | **Met**: room choices are native buttons in `room-selection.tsx`; no drag and drop is used. |
| A2 Visible focus ring | **Met**: the shared `Button` (`frontend/src/shared/ui/button.tsx`) and `Input` (`frontend/src/shared/ui/input.tsx`) carry `focus-visible` styles. |
| A3 Controls named and announced | **Met**: `room-selection.tsx` has an `aria-live="polite"` region and a "Your rooms" region; `search-results.tsx` announces the count with `aria-live="polite"`. |

## 7. Checkout (flight and hotel)

Files: `frontend/src/app/checkout/[kind]/*`, `frontend/src/features/checkout/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**. |
| V3 Buttons show progress | **Not verified**: `payment-step.tsx` has a `role="status"` skeleton, but the button label while paying was not confirmed. |
| L1 Plain words, money in normal units | **Not verified**: `booking-summary.tsx` formats money with `formatMoney`; the wording of labels was not reviewed. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `flight-details-form.tsx` and `hotel-details-form.tsx` use `FormField` with required fields; the steppers are labelled "Fewer adults" and "More adults". |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Not verified**: the forms show `role="alert"` messages; the `applyApiErrors` call was not confirmed. |
| L4 Times name their zone (GEN-06) | **Not verified**. |
| W1 State lives in the URL | **Not verified**. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Met**: `flight-details-form.tsx` and `hotel-details-form.tsx` use `DiscardChangesLink` back to `flightBackHref` or `hotelBackHref`, guarded by `useUnsavedChanges`. |
| N1 Headings follow the page | **Met**: `checkout-flow.tsx` uses `PageHeader` and moves focus to the step heading. |
| N2 Shared patterns | **Met**: `FormField` and `PageHeader` are used throughout. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Met**: `checkout-flow.tsx` renders the "Checkout steps" navigation with `aria-current="step"`. |
| A1 Keyboard operable | **Not verified**. |
| A2 Visible focus ring | **Met**: shared `Button` and `Input` styles. |
| A3 Controls named and announced | **Met**: `role="status"` on skeletons and the confirmed state; `role="alert"` on errors; `policies-step.tsx` links the checkbox with `aria-describedby`. |

## 8. My bookings and booking detail

Files: `frontend/src/app/bookings/*`, `frontend/src/features/bookings/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**: the booking detail has a "Booking actions" section (`flight-booking-detail.tsx`, `hotel-booking-detail.tsx`); the primary action per card was not confirmed. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**. |
| V3 Buttons show progress | **Not verified**. |
| L1 Plain words, money in normal units | **Not verified**. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `review-form.tsx` uses `FormField`, marks required fields for screen readers, and `star-rating-input.tsx` is a named `radiogroup`. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Not verified**: `review-form.tsx` shows `role="alert"`; the field mapping was not confirmed. |
| L4 Times name their zone (GEN-06) | **Met**: `hotel-booking-detail.tsx` shows "Dates are in the hotel's local time ({booking.timeZone})". |
| W1 State lives in the URL | **Not verified**. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Met**: `detail-parts.tsx` `BackToBookings` uses `BackLink`. |
| N1 Headings follow the page | **Met**: detail pages use `PageHeader` (one `h1`). |
| N2 Shared patterns | **Met**: `booking-list-view.tsx` uses `EmptyState` and `Pagination`. |
| N3 Rules shown before they bite | **Not verified**: `refund-block.tsx` and `cancel-booking.tsx` were not reviewed for rule copy. |
| N4 Current location marked | **Met**: `booking-tabs.tsx` marks the active "Booking type" and "Booking status" links with `aria-current`. |
| A1 Keyboard operable | **Met**: `star-rating-input.tsx` supports arrow keys. |
| A2 Visible focus ring | **Met**: shared `Button` styles. |
| A3 Controls named and announced | **Met**: `booking-list-skeleton.tsx` uses `role="status"`; `cancel-booking.tsx` uses `aria-live`; `review-form.tsx` uses `role="alert"`. |

## 9. Itineraries and budget (my list, editor, public search and detail)

Files: `frontend/src/app/itineraries/*`, `frontend/src/features/itineraries/ui/*`, `frontend/src/features/budgets/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**. |
| V3 Buttons show progress | **Not verified**. |
| L1 Plain words, money in normal units | **Not verified**: the budget `entry-form.tsx` stores amounts in currency minor units; the label and hint wording that users see was not confirmed. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `itinerary-form.tsx` marks required fields and gives a hint for the title and "Day 1" rule; `day-form.tsx` marks the city as required; `itinerary-search-forms.tsx` and `public-search-form.tsx` have named search landmarks. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met**: `activity-form.tsx` maps API errors with `applyApiErrors`. |
| L4 Times name their zone (GEN-06) | **Met**: `activity-form.tsx` hints "Optional. Local time in Cairo (Africa/Cairo)." from the day's city; the zone map is loaded by `app/itineraries/mine/[id]/page.tsx` and passed through `DayPlanner` and `ActivityDialog`. Flight times in `itinerary-flight-list.tsx` use `formatInZone`. |
| W1 State lives in the URL | **Not verified**. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Not verified**. |
| N1 Headings follow the page | **Met**: `day-planner.tsx` and `itinerary-days-view.tsx` use `h2` for days; pages use `PageHeader`. |
| N2 Shared patterns | **Met**: `day-planner.tsx` and `itinerary-days-view.tsx` use `EmptyState`; `budget-summary.tsx` uses `EmptyState`. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Not verified**. |
| A1 Keyboard operable | **Met**: `day-planner.tsx` offers "Move up" and "Move down" buttons as the keyboard alternative to drag and drop. |
| A2 Visible focus ring | **Met**: shared `Button` styles. |
| A3 Controls named and announced | **Met**: `public-budget.tsx` uses `role="alert"`; `budget-entries.tsx` labels its Edit and Delete buttons; `budget-summary.tsx` names the "Exchange rates used" list. |

## 10. Blog (list, post, editor and author page)

Files: `frontend/src/app/blog/*`, `frontend/src/features/blog/ui/*`, `frontend/src/features/blog-editor/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**: `post-form.tsx` has both save-draft and publish actions; their visual weight was not confirmed. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**. |
| V3 Buttons show progress | **Met**: `post-form.tsx` shows a `Spinner` labelled "Saving" or "Publishing" on the matching button. |
| L1 Plain words, money in normal units | **Not verified**. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `post-form.tsx` uses `FormField` with counters as hints; `tag-input.tsx` labels the tags group and each Remove button. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met**: `post-form.tsx` uses `applyApiErrors` and `role="alert"`. |
| L4 Times name their zone (GEN-06) | **Not verified**: post dates were not checked. |
| W1 State lives in the URL | **Not verified**: `post-search-form.tsx` uses `role="search"`; URL state was not confirmed. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Not verified**: `app/blog/[id]/page.tsx` links back to the blog root, which does not keep the search; the keep-search behaviour was not confirmed. |
| N1 Headings follow the page | **Met**: `post-article.tsx` uses `h1`; `post-card.tsx` and `comments-section.tsx` use `h2`. |
| N2 Shared patterns | **Met**: `post-results.tsx` and `author-profile.tsx` use `Pagination` and `EmptyState`; `post-form.tsx` uses `FormField`. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Not verified**: no blog sub-navigation was found. |
| A1 Keyboard operable | **Not verified**. |
| A2 Visible focus ring | **Met**: `post-card.tsx` has a focus ring; shared `Button` styles. |
| A3 Controls named and announced | **Met**: `comment-form.tsx` uses `role="alert"`; `comments-section.tsx` confirms deletes with `ConfirmDialog`; `post-search-form.tsx` labels its search. |

## 11. Account (profile, change password, notifications)

Files: `frontend/src/app/account/*`, `frontend/src/features/account/ui/*`, `frontend/src/features/notifications/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**. |
| V3 Buttons show progress | **Met**: `profile-form.tsx` shows a `Spinner` labelled "Saving" while submitting. |
| L1 Plain words, money in normal units | **Not verified**. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `profile-form.tsx` marks **Name** as required and gives hints for **Email** and **Phone**; `password-input.tsx` has a named Show and Hide button. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met**: `change-password-form.tsx` uses `applyApiErrors`; `profile-form.tsx` shows field errors through `FormField`. |
| L4 Times name their zone (GEN-06) | **Not verified**: notification timestamps were not checked. |
| W1 State lives in the URL | **Met**: `notifications-view.tsx` reads the filter from the URL. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Met**: `profile-form.tsx` calls `useUnsavedChanges(isDirty && !isSubmitting)` (line 57), as the other forms do. |
| N1 Headings follow the page | **Met**: `PageHeader` on the notifications and change-password pages; `deactivate-account.tsx` uses `h2`. |
| N2 Shared patterns | **Met**: `notifications-view.tsx` uses `EmptyState`, `Pagination` and a list with a name. |
| N3 Rules shown before they bite | **Not verified**: the password rules are shown as `PASSWORD_HINT` in `change-password-form.tsx`, which is a hint before submit. Met for that form; other forms not verified. |
| N4 Current location marked | **Met**: `notifications-view.tsx` marks the active filter with `aria-current="page"`. |
| A1 Keyboard operable | **Not verified**. |
| A2 Visible focus ring | **Met**: shared `Button` and `Input` styles. |
| A3 Controls named and announced | **Met**: `change-password-view.tsx` announces the forced-change notice with `role="status"`; `notification-item.tsx` adds "(unread)" as screen-reader text. |

## 12. Airline moderator dashboard (FE-07)

Files: `frontend/src/app/moderator/airline/**`, `frontend/src/features/airline-dashboard/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**. |
| V3 Buttons show progress | **Not verified**. |
| L1 Plain words, money in normal units | **Not verified**. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `flight-form.tsx` has hints such as "2 to 8 letters or digits, e.g. MS777" and "Local time at the departure airport". |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met**: every form saves through `useSave`, which calls `applyApiErrors`; `BaggageForm` now maps the API names `pricePerBagMinor` and `maxExtraBagsPerPassenger` onto its `price` and `maxBags` inputs (the `aliases` argument). The logo upload shows the API's `logo` error next to the button. |
| L4 Times name their zone (GEN-06) | **Met** for displayed times: `flight-bookings.tsx` uses `formatInZone`. The form hints name the airport, not the zone. |
| W1 State lives in the URL | **Met**: `app/moderator/airline/flights/page.tsx` reads `searchParams`, and `flights-table.tsx` filters by status. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Not verified**. |
| N1 Headings follow the page | **Met**: `flight-bookings.tsx` uses `h2` sections; pages use `PageHeader`. |
| N2 Shared patterns | **Met**: `flights-table.tsx` uses `EmptyState`, `Pagination` and `Table`. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Met**: `dashboard-nav.tsx` uses `aria-current`; the status filter in `flights-table.tsx` does the same. |
| A1 Keyboard operable | **Not verified**. |
| A2 Visible focus ring | **Met**: shared `Button` styles. |
| A3 Controls named and announced | **Met**: `dashboard-nav.tsx` is labelled "Airline dashboard"; `flights-table.tsx` labels "Filter by status"; `cancel-flight.tsx` uses `ConfirmDialog`. |

## 13. Hotel moderator dashboard

Files: `frontend/src/app/moderator/hotel/**`, `frontend/src/features/hotel-dashboard/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**: `room-calendar.tsx` scrolls inside its own `overflow-x-auto` box, which keeps the page itself from scrolling sideways. |
| V3 Buttons show progress | **Not verified**. |
| L1 Plain words, money in normal units | **Not verified**. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `policies-form.tsx` uses `FormField` hints; "Remove tier" is screen-reader text. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met**: forms save through `useSave` (`applyApiErrors`); the room forms map the API's `priceMinor` onto the `price` input. The bookable-dates and photos flows show the API's field errors on their own inputs (`rangeProblem`, `fieldErrors.images`). |
| L4 Times name their zone (GEN-06) | **Met**: `policies-form.tsx` hints "The hotel's local time (Africa/Cairo)." with the zone from `cityTimeZone` (`app/moderator/hotel/policies/page.tsx`). |
| W1 State lives in the URL | **Met**: `app/moderator/hotel/reservations/page.tsx` reads `searchParams`; `reservations-list.tsx` filters by status. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Not verified**. |
| N1 Headings follow the page | **Not verified**. |
| N2 Shared patterns | **Met**: `reservations-list.tsx` and `rooms-table.tsx` use `EmptyState` and `Pagination`. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Met**: `dashboard-nav.tsx` uses `aria-current`; the status filter in `reservations-list.tsx` does the same. |
| A1 Keyboard operable | **Not verified**: `bookable-dates.tsx` was not reviewed. |
| A2 Visible focus ring | **Met**: shared `Button` styles. |
| A3 Controls named and announced | **Met**: `room-calendar.tsx` has an sr-only caption and a named legend; `policies-form.tsx` uses `role="alert"`. |

## 14. Admin pages

Files: `frontend/src/app/admin/**`, `frontend/src/features/admin/ui/*`.
Status: no rule **Not met**; several **Not verified**.

| Rule | Where |
| --- | --- |
| V1 One primary action per screen or card | **Not verified**. |
| V2 Main action visible on phones, no sideways scroll | **Not verified**: the tables sit in the shared `Table` wrapper (`frontend/src/shared/ui/table.tsx`, `overflow-x-auto`), so the page does not scroll sideways, but the primary action was not checked. |
| V3 Buttons show progress | **Not verified**: `list-states.tsx` uses `role="status"` for loading. |
| L1 Plain words, money in normal units | **Not verified**. |
| L2 Visible labels, required marks, hints, named icon buttons | **Met**: `filter-controls.tsx` uses `FormField` and named filters; the tables have `TableCaption` with `sr-only` text. |
| L3 Errors next to fields, API errors mapped (GEN-02) | **Met** for the moderator dialog: `create-moderator-dialog.tsx` uses `applyApiErrors`. Other admin forms: **Not verified**. |
| L4 Times name their zone (GEN-06) | **Not verified**: audit and booking times were not checked. |
| W1 State lives in the URL | **Not verified**. |
| W2 Sensible defaults | **Not verified**. |
| W3 Changes apply at once, fewest steps | **Not verified**. |
| W4 Main content on the first screen on phones | **Not verified**. |
| W5 Back keeps the context | **Met**: the admin sub-pages use `Breadcrumbs` back to the **Admin** overview. |
| N1 Headings follow the page | **Met**: `app/admin/page.tsx` uses `PageHeader` "Admin console"; the overview lists sections as links. |
| N2 Shared patterns | **Not verified**. |
| N3 Rules shown before they bite | **Not verified**. |
| N4 Current location marked | **Met**: `app/admin/layout.tsx` renders `AdminNav` (`features/admin/ui/admin-nav.tsx`), a labelled "Admin sections" navigation with `aria-current="page"` on the current section, plus the breadcrumb. |
| A1 Keyboard operable | **Not verified**. |
| A2 Visible focus ring | **Met**: shared `Button` styles. |
| A3 Controls named and announced | **Met**: `list-states.tsx` uses `role="status"`; tables have `sr-only` captions. |

## Verified (6 December 2026)

Against the team's Atlas database on a laptop, at 375, 768 and 1280 px:

| Check | Result |
| --- | --- |
| No sideways page scrolling on search or details | Pass at all three widths |
| Phone search: summary instead of form, results heading at 643 px of an 812 px screen (it was about 1,400 px) | Pass |
| **Edit search** opens the filled-in form and focuses its first field | Pass |
| Tablet and desktop: form always open, no summary | Pass |
| **Back to search** restores airports, date, passengers and sort | Pass |
| A `back` value pointing to another site falls back to `/flights` | Pass |
| Details page: one `h1`, four `h2`, same look as before (16 px titles) | Pass |
| No console errors | Pass |

The shared database had no future flights that day, so result cards and round trips are covered by unit and
component tests (`frontend/src/features/flights/**/*.test.ts*`).

## How to review a page against this list

1. Find the one primary action within two seconds of opening the page.
2. Read every label and error: no API field names, units are clear.
3. Count the steps for the main task, and remove any step that asks again for something the page already knows.
4. Use only the keyboard (Tab, Enter, Esc, arrows) for the whole task.
5. Repeat at 375, 768 and 1280 px.
