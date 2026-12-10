/**
 * Hotel details page helpers (HTL-02, HTL-09, HTL-10, HTL-24). Pure: no React, no fetch.
 *
 *   /hotels/<hotelId>?city=cairo&checkIn=…&checkOut=…&guests=2&reviews=2
 *
 * The page keeps the search that led to it in its URL, so "Back to results" returns to the same
 * list and the room picker (next PR) knows the stay.
 */

type SearchParams = Record<string, string | string[] | undefined>;

const MONGO_ID = /^[a-f0-9]{24}$/i;

/** Hotel ids are Mongo ids; anything else is a 404 without asking the API. */
export function isHotelId(value: string): boolean {
  return MONGO_ID.test(value);
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/** This page's own lists, each paged in the URL: `?reviews=` (HTL-24) and `?roomsPage=` (HTL-15). */
export type DetailsList = 'reviews' | 'roomsPage';

function listPage(params: SearchParams, list: DetailsList): number {
  const raw = one(params[list]);
  return /^\d{1,5}$/.test(raw) && Number(raw) >= 1 ? Number(raw) : 1;
}

/** The reviews page from `?reviews=`, 1 when missing or not a page number. */
export function reviewsPage(params: SearchParams): number {
  return listPage(params, 'reviews');
}

/** The free-rooms page from `?roomsPage=`, 1 when missing or not a page number. */
export function roomsPage(params: SearchParams): number {
  return listPage(params, 'roomsPage');
}

/** The search parameters this page carries for the search page, in their original order. */
const SEARCH_KEYS = [
  'city',
  'country',
  'checkIn',
  'checkOut',
  'guests',
  'rooms',
  'minPrice',
  'maxPrice',
  'minRating',
  'sort',
  'page',
] as const;

/** The search query this page was opened with ('' when it was opened directly). */
export function searchQuery(params: SearchParams): string {
  const q = new URLSearchParams();
  for (const key of SEARCH_KEYS) {
    const value = one(params[key]);
    if (value) q.set(key, value);
  }
  return q.toString();
}

/** This page's URL for a page of one list, keeping the search and the other list's page. */
export function listHref(
  hotelId: string,
  params: SearchParams,
  list: DetailsList,
  page: number,
): string {
  const q = new URLSearchParams(searchQuery(params));
  const other: DetailsList = list === 'reviews' ? 'roomsPage' : 'reviews';
  const otherPage = listPage(params, other);
  for (const [key, value] of [
    ['roomsPage', list === 'roomsPage' ? page : otherPage],
    ['reviews', list === 'reviews' ? page : otherPage],
  ] as const)
    if (value > 1) q.set(key, String(value));
  const query = q.toString();
  return `/hotels/${hotelId}${query ? `?${query}` : ''}`;
}

/** This page's URL for a reviews page, keeping the search it came from. */
export function reviewsHref(
  hotelId: string,
  params: SearchParams,
  page: number,
): string {
  return listHref(hotelId, params, 'reviews', page);
}

export type CancellationTier = { daysBefore: number; refundPercent: number };

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
const percent = (n: number) => `${Number(n.toFixed(2))}%`;

/**
 * The HTL-10 cancellation policy in words, most generous first. A tier applies when cancelling at
 * least `daysBefore` days ahead; later than the smallest tier refunds nothing.
 */
export function describeCancellation(
  tiers: readonly CancellationTier[],
): string[] {
  if (tiers.length === 0)
    return ['Cancellations are not refunded at this hotel.'];
  const sorted = [...tiers].sort((a, b) => b.daysBefore - a.daysBefore);
  const lines = sorted.map(({ daysBefore, refundPercent }) => {
    const when =
      daysBefore === 0
        ? 'Cancel up to check-in day'
        : `Cancel ${days(daysBefore)} or more before check-in`;
    return refundPercent === 0
      ? `${when}: no refund.`
      : `${when}: ${percent(refundPercent)} refund.`;
  });
  const last = sorted[sorted.length - 1];
  if (last.daysBefore > 0)
    lines.push(
      `Cancel less than ${days(last.daysBefore)} before check-in: no refund.`,
    );
  return lines;
}

/** "14:00" for a set HH:mm time (HTL-09), or a note while the hotel has not set it. */
export function stayTime(time: string | null): string {
  return time && /^\d{2}:\d{2}$/.test(time) ? time : 'Not set yet';
}
