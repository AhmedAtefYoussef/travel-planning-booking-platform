/**
 * Room calendar (HTL-08) and reservations list (HTL-22) helpers for the hotel dashboard. Dates are
 * the hotel's local `YYYY-MM-DD` dates, never shifted by the visitor's time zone. Pure.
 *
 *   /moderator/hotel/calendar?from=2028-03-01&days=14&page=2
 *   /moderator/hotel/reservations?status=CONFIRMED&page=2
 */
import { addDays, isIsoDate, todayIn } from '@/shared/lib/dates';

type SearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/** A page number from the URL, 1 when missing or not a page number. */
export function pageParam(params: SearchParams): number {
  const raw = one(params.page);
  return /^\d{1,5}$/.test(raw) && Number(raw) >= 1 ? Number(raw) : 1;
}

/** Window lengths the calendar offers; the API allows up to 62 nights. */
export const WINDOW_DAYS = [7, 14, 30] as const;
export type WindowDays = (typeof WINDOW_DAYS)[number];

export type CalendarWindow = {
  /** First night shown. */
  from: string;
  /** The day after the last night (the API's exclusive `to`). */
  to: string;
  days: WindowDays;
  page: number;
};

/** The window in the URL, defaulting to two weeks from today. Bad values fall back quietly. */
export function parseWindow(
  params: SearchParams,
  today: string = todayIn(),
): CalendarWindow {
  const rawFrom = one(params.from);
  const from = isIsoDate(rawFrom) ? rawFrom : today;
  const rawDays = Number(one(params.days));
  const days = (WINDOW_DAYS as readonly number[]).includes(rawDays)
    ? (rawDays as WindowDays)
    : 14;
  return { from, to: addDays(from, days), days, page: pageParam(params) };
}

/** The calendar URL for a window; rooms restart at page 1 unless a page is given. */
export function calendarHref(
  base: string,
  window: Pick<CalendarWindow, 'from' | 'days'>,
  page = 1,
): string {
  const q = new URLSearchParams({
    from: window.from,
    days: String(window.days),
  });
  if (page > 1) q.set('page', String(page));
  return `${base}?${q.toString()}`;
}

/** The windows just before and after, for the arrows. */
export function shiftWindow(window: CalendarWindow, direction: -1 | 1) {
  return {
    from: addDays(window.from, direction * window.days),
    days: window.days,
  };
}

export type NightStatus =
  'AVAILABLE' | 'BOOKED' | 'BLOCKED' | 'HELD' | 'NOT_BOOKABLE';

/** Each status has a word and a letter, so colour never carries the meaning alone (GEN-17). */
export const NIGHT_STATUS: Record<
  NightStatus,
  { label: string; short: string; tone: string }
> = {
  AVAILABLE: {
    label: 'Available',
    short: 'A',
    tone: 'bg-success/12 text-success',
  },
  BOOKED: {
    label: 'Booked',
    short: 'B',
    tone: 'bg-primary text-primary-foreground',
  },
  HELD: {
    label: 'Held for payment',
    short: 'H',
    tone: 'bg-warning/20 text-warning',
  },
  BLOCKED: {
    label: 'Blocked',
    short: 'X',
    tone: 'bg-destructive/12 text-destructive',
  },
  NOT_BOOKABLE: {
    label: 'Not bookable',
    short: '–',
    tone: 'bg-muted text-muted-foreground',
  },
};

/** What a cell says to a screen reader and in its tooltip. */
export function nightDescription(night: {
  date: string;
  status: NightStatus;
  reference: string | null;
}): string {
  const base = `${night.date}: ${NIGHT_STATUS[night.status].label}`;
  return night.reference ? `${base}, reservation ${night.reference}` : base;
}

/** HTL-22 status filter; '' lists every reservation (expired holds are never listed). */
export const RESERVATION_FILTERS = [
  '',
  'CONFIRMED',
  'PENDING_PAYMENT',
  'COMPLETED',
  'CANCELLED',
] as const;
export type ReservationFilter = (typeof RESERVATION_FILTERS)[number];

export function parseReservationFilter(
  params: SearchParams,
): ReservationFilter {
  const raw = one(params.status).toUpperCase();
  return (RESERVATION_FILTERS as readonly string[]).includes(raw)
    ? (raw as ReservationFilter)
    : '';
}

export function reservationsHref(
  base: string,
  status: ReservationFilter,
  page = 1,
): string {
  const q = new URLSearchParams();
  if (status) q.set('status', status);
  if (page > 1) q.set('page', String(page));
  const query = q.toString();
  return query ? `${base}?${query}` : base;
}

/** "2 adults, 1 child" for a reservation's guests. */
export function guestsText(adults: number, children: number): string {
  const a = `${adults} adult${adults === 1 ? '' : 's'}`;
  if (children === 0) return a;
  return `${a}, ${children} child${children === 1 ? '' : 'ren'}`;
}
