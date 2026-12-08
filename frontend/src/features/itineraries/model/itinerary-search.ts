import { ROUTES } from '@/shared/config/routes';
import { parsePageParam } from './page-param';

type Params = Record<string, string | string[] | undefined>;

export const MAX_GUESTS = 50;
export const MAX_ROOMS = 20;
function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

/** A whole number in min..max; '' means "use the fallback" without an error. */
function whole(
  raw: string,
  min: number,
  max: number,
  fallback: number,
  message: string,
): { value: number; error?: string } {
  if (raw === '') return { value: fallback };
  if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max)
    return { value: fallback, error: message };
  return { value: Number(raw) };
}

// ---------------------------------------------------------------- hotels (ITN-25)

export type HotelsQuery = {
  group: number;
  guests: number;
  rooms: number;
  page: number;
};
export type HotelsField = 'group' | 'guests' | 'rooms';

export function parseHotelsQuery(
  params: Params,
  groupCount: number,
): {
  query: HotelsQuery;
  errors: Partial<Record<HotelsField, string>>;
  raw: Record<HotelsField, string>;
} {
  const errors: Partial<Record<HotelsField, string>> = {};
  const raw = {
    group: first(params.group),
    guests: first(params.guests),
    rooms: first(params.rooms),
  };

  const group = whole(
    raw.group,
    1,
    Math.max(1, groupCount),
    1,
    "Choose one of the itinerary's city groups.",
  );
  if (group.error) errors.group = group.error;

  const guests = whole(
    raw.guests,
    1,
    MAX_GUESTS,
    2,
    `Guests must be a whole number from 1 to ${MAX_GUESTS}.`,
  );
  if (guests.error) errors.guests = guests.error;

  const rooms = whole(
    raw.rooms,
    1,
    MAX_ROOMS,
    1,
    `Rooms must be a whole number from 1 to ${MAX_ROOMS}.`,
  );
  if (rooms.error) errors.rooms = rooms.error;
  else if (rooms.value > guests.value)
    errors.rooms = 'Each room needs at least one guest.';

  return {
    query: {
      group: group.value,
      guests: guests.value,
      rooms: rooms.value,
      page: parsePageParam(first(params.page)),
    },
    errors,
    raw,
  };
}

export function toHotelsApiQuery(q: HotelsQuery): {
  group: number;
  guests: number;
  rooms: number;
  page: number;
} {
  return { group: q.group, guests: q.guests, rooms: q.rooms, page: q.page };
}

function withQuery(path: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

const itineraryPath = (id: string) =>
  `${ROUTES.myItineraries}/${encodeURIComponent(id)}`;

/** The hotel search page of an itinerary, without a query (the search form's action). */
export function itineraryHotelsPath(itineraryId: string): string {
  return `${itineraryPath(itineraryId)}/hotels`;
}

export function itineraryHotelsHref(
  itineraryId: string,
  q: Partial<HotelsQuery> = {},
): string {
  const query: HotelsQuery = {
    group: 1,
    guests: 2,
    rooms: 1,
    page: 1,
    ...q,
  };
  const params = new URLSearchParams();
  params.set('group', String(query.group));
  params.set('guests', String(query.guests));
  if (query.rooms !== 1) params.set('rooms', String(query.rooms));
  if (query.page !== 1) params.set('page', String(query.page));
  return withQuery(itineraryHotelsPath(itineraryId), params);
}

/** Nights between two YYYY-MM-DD dates (UTC, so daylight saving never shifts the count). */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const ms = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(checkOut) - ms(checkIn)) / 86_400_000);
}
