import { ROUTES } from '@/shared/config/routes';
import { isCalendarDate } from './itinerary-form';
import { parsePageParam } from './page-param';

type Params = Record<string, string | string[] | undefined>;

export const MAX_GUESTS = 50;
export const MAX_ROOMS = 20;
export const MAX_PASSENGERS = 9;
export const CABINS = [
  'ECONOMY',
  'PREMIUM_ECONOMY',
  'BUSINESS',
  'FIRST',
] as const;
export type Cabin = (typeof CABINS)[number];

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

// ---------------------------------------------------------------- flights (ITN-26)

export type TripType = 'ONE_WAY' | 'ROUND_TRIP';
export type FlightsQuery = {
  origin?: string;
  tripType: TripType;
  departureDate?: string;
  returnDate?: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass?: Cabin;
  page: number;
  returnPage: number;
};
export type FlightsField =
  | 'origin'
  | 'tripType'
  | 'departureDate'
  | 'returnDate'
  | 'adults'
  | 'children'
  | 'infants'
  | 'cabinClass';

export function parseFlightsQuery(params: Params): {
  query: FlightsQuery;
  errors: Partial<Record<FlightsField, string>>;
  raw: Record<FlightsField, string>;
} {
  const errors: Partial<Record<FlightsField, string>> = {};
  const raw = {
    origin: first(params.origin),
    tripType: first(params.tripType),
    departureDate: first(params.departureDate),
    returnDate: first(params.returnDate),
    adults: first(params.adults),
    children: first(params.children),
    infants: first(params.infants),
    cabinClass: first(params.cabinClass),
  };
  const query: FlightsQuery = {
    tripType: 'ONE_WAY',
    adults: 1,
    children: 0,
    infants: 0,
    page: parsePageParam(first(params.page)),
    returnPage: parsePageParam(first(params.returnPage)),
  };

  const origin = raw.origin.toUpperCase();
  if (origin) {
    if (/^[A-Z]{3}$/.test(origin)) query.origin = origin;
    else errors.origin = 'Choose the airport you fly from.';
  }

  const tripType = raw.tripType.toUpperCase();
  if (tripType === 'ONE_WAY' || tripType === 'ROUND_TRIP')
    query.tripType = tripType;
  else if (tripType) errors.tripType = 'Choose one way or round trip.';

  let departure: string | undefined;
  if (raw.departureDate) {
    if (isCalendarDate(raw.departureDate)) departure = raw.departureDate;
    else errors.departureDate = 'Enter a valid date.';
  }
  let returning: string | undefined;
  if (raw.returnDate) {
    if (isCalendarDate(raw.returnDate)) returning = raw.returnDate;
    else errors.returnDate = 'Enter a valid date.';
  }
  if (departure) query.departureDate = departure;
  if (returning && query.tripType === 'ROUND_TRIP') {
    if (departure && returning < departure)
      errors.returnDate = 'The return cannot be before the departure.';
    else query.returnDate = returning;
  }

  const adults = whole(
    raw.adults,
    1,
    MAX_PASSENGERS,
    1,
    `Adults must be a whole number from 1 to ${MAX_PASSENGERS}.`,
  );
  if (adults.error) errors.adults = adults.error;
  query.adults = adults.value;

  const children = whole(
    raw.children,
    0,
    MAX_PASSENGERS,
    0,
    `Children must be a whole number from 0 to ${MAX_PASSENGERS}.`,
  );
  if (children.error) errors.children = children.error;
  query.children = children.value;

  const infants = whole(
    raw.infants,
    0,
    MAX_PASSENGERS,
    0,
    `Infants must be a whole number from 0 to ${MAX_PASSENGERS}.`,
  );
  if (infants.error) errors.infants = infants.error;
  else if (infants.value > query.adults) {
    errors.infants = 'Each infant needs an adult.';
    query.infants = 0;
  } else query.infants = infants.value;

  const cabin = raw.cabinClass.toUpperCase();
  if (cabin && cabin !== 'ANY') {
    const match = CABINS.find((c) => c === cabin);
    if (match) query.cabinClass = match;
    else errors.cabinClass = 'Choose a cabin from the list.';
  }

  return { query, errors, raw };
}

/** The query sent to GET /api/itineraries/:id/flights (only the values that are set). */
export type FlightsApiQuery = {
  tripType: TripType;
  adults: number;
  children: number;
  infants: number;
  page: number;
  origin?: string;
  departureDate?: string;
  returnDate?: string;
  cabinClass?: Cabin;
  returnPage?: number;
};

export function toFlightsApiQuery(q: FlightsQuery): FlightsApiQuery {
  return {
    tripType: q.tripType,
    adults: q.adults,
    children: q.children,
    infants: q.infants,
    page: q.page,
    ...(q.origin ? { origin: q.origin } : {}),
    ...(q.departureDate ? { departureDate: q.departureDate } : {}),
    ...(q.returnDate ? { returnDate: q.returnDate } : {}),
    ...(q.cabinClass ? { cabinClass: q.cabinClass } : {}),
    ...(q.tripType === 'ROUND_TRIP' ? { returnPage: q.returnPage } : {}),
  };
}

// ---------------------------------------------------------------- page URLs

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

/** The flight search page of an itinerary, without a query (the search form's action). */
export function itineraryFlightsPath(itineraryId: string): string {
  return `${itineraryPath(itineraryId)}/flights`;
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

export function itineraryFlightsHref(
  itineraryId: string,
  q: Partial<FlightsQuery> = {},
): string {
  const params = new URLSearchParams();
  if (q.origin) params.set('origin', q.origin);
  if (q.tripType && q.tripType !== 'ONE_WAY')
    params.set('tripType', q.tripType);
  if (q.departureDate) params.set('departureDate', q.departureDate);
  if (q.returnDate) params.set('returnDate', q.returnDate);
  if (q.adults !== undefined && q.adults !== 1)
    params.set('adults', String(q.adults));
  if (q.children) params.set('children', String(q.children));
  if (q.infants) params.set('infants', String(q.infants));
  if (q.cabinClass) params.set('cabinClass', q.cabinClass);
  if (q.page !== undefined && q.page !== 1) params.set('page', String(q.page));
  if (q.returnPage !== undefined && q.returnPage !== 1)
    params.set('returnPage', String(q.returnPage));
  return withQuery(itineraryFlightsPath(itineraryId), params);
}

/** Nights between two YYYY-MM-DD dates (UTC, so daylight saving never shifts the count). */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const ms = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(checkOut) - ms(checkIn)) / 86_400_000);
}
