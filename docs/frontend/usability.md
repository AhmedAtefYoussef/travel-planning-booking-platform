# Usability checklist (GEN-15)

GEN-15: *"The system shall provide an intuitive, easy-to-learn interface with clearly visible actions,
understandable labels, and efficient workflows that minimize unnecessary steps and user effort."*

This page lists the rules the flight search, results and details pages (FE-06) and the airline moderator
dashboard (FE-07, section 6) follow, and where each one lives in the code. Use it as a checklist when you
build or review a page.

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

## 6. Airline moderator dashboard (FE-07)

| Rule | Where |
| --- | --- |
| One primary action per screen: the submit button of each form (for example **Save cabin**), **New flight** on the flights list. Secondary actions are `outline` or `ghost`; the one destructive action, **Cancel flight**, is red and always asks first (**Keep flight** / **Cancel flight**, GEN-03). | [`flight-form.tsx`](../../frontend/src/features/airline-dashboard/ui/flight-form.tsx), [`flights-table.tsx`](../../frontend/src/features/airline-dashboard/ui/flights-table.tsx), [`cancel-flight.tsx`](../../frontend/src/features/airline-dashboard/ui/cancel-flight.tsx) |
| Plain labels with hints that give the rule or unit: "Flight number" (*2 to 8 letters or digits, e.g. MS777*), "Departure" (*Local time at the departure airport*), "Extra bags per passenger" (*0 means no extra bags are sold*). Fares are typed in normal units and sent in minor units. | `FlightForm`, [`policy-forms.tsx`](../../frontend/src/features/airline-dashboard/ui/policy-forms.tsx), [`forms.ts`](../../frontend/src/features/airline-dashboard/model/forms.ts) |
| Errors sit next to the field they belong to, including the API's own field errors (a duplicate flight number, arrival before departure, a repeated refund threshold); other failures show one `FormAlert` with a plain message (GEN-02). | shared `useSave`, `FormAlert`, `describeApiError` |
| Mistakes are caught before upload: the logo must be JPG or PNG and at most 5 MB, checked in the browser first (the server checks again). | `forms.ts` logo check, [`profile-form.tsx`](../../frontend/src/features/airline-dashboard/ui/profile-form.tsx) |
| Fewer steps: the refund tier editor previews the refund live ("Try it: days left before departure") so the moderator sees the effect before saving. | `PolicyForms` |
| Lists behave like the rest of the app: status filters, the shared `Pagination` (10 per page, GEN-05) and the shared `EmptyState` with a hint (GEN-04: an empty flights list says "Create your first flight, then add its cabins…", an empty bookings list "Bookings appear here once travellers pay."). | `FlightsTable`, [`flight-bookings.tsx`](../../frontend/src/features/airline-dashboard/ui/flight-bookings.tsx) |
| Times name their zone: flight times are entered and shown in each airport's local time (GEN-06). | `FlightForm`, `FlightBookings` |
| Icon buttons have names screen readers read ("Remove tier 2", "Edit Economy cabin"); icons are `aria-hidden`; the refund preview is announced as it changes (`aria-live`). | `PolicyForms`, [`cabins-editor.tsx`](../../frontend/src/features/airline-dashboard/ui/cabins-editor.tsx) |
| The passenger list downloads with one click (**Export passengers (CSV)**). | `FlightBookings` |

These flows run end to end (Playwright) in [`airline-dashboard.spec.ts`](../../frontend/e2e/airline-dashboard.spec.ts): profile and flight list, a duplicate flight number and arrival-before-departure on their fields, baggage and refund tiers, and create flight → add and edit a cabin → bookings → cancel after confirming.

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
