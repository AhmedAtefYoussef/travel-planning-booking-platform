/** Favourites (BON-02): list filters, links and labels. Pure. */
import type { Schemas } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';

export type Favourite = Schemas['FavouriteDto'];
export type FavouriteType = Favourite['type'];

export const FILTERS = ['all', 'hotels', 'itineraries'] as const;
export type Filter = (typeof FILTERS)[number];

export const FILTER_LABELS: Record<Filter, string> = {
  all: 'All',
  hotels: 'Hotels',
  itineraries: 'Itineraries',
};

const FILTER_TYPES: Record<Filter, FavouriteType | undefined> = {
  all: undefined,
  hotels: 'HOTEL',
  itineraries: 'ITINERARY',
};

export interface ListParams {
  filter: Filter;
  page: number;
}

type RawQuery = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** `?filter=hotels&page=2`; anything unexpected falls back to the first page of everything. */
export function parseListParams(query: RawQuery): ListParams {
  const raw = first(query.filter);
  const filter: Filter = FILTERS.includes(raw as Filter)
    ? (raw as Filter)
    : 'all';
  const n = Number(first(query.page));
  const page = Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
  return { filter, page };
}

export function listHref({ filter, page }: ListParams): string {
  const query = new URLSearchParams();
  if (filter !== 'all') query.set('filter', filter);
  if (page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `${ROUTES.favourites}?${qs}` : ROUTES.favourites;
}

/** The API query: the page and, for a tab, the type (GEN-05: no page size). */
export function apiQuery({ filter, page }: ListParams): {
  page: number;
  type?: FavouriteType;
} {
  const type = FILTER_TYPES[filter];
  return type ? { page, type } : { page };
}

/** The `:type` path segment of /api/favourites/:type/:id. */
export function typeSegment(type: FavouriteType): 'hotel' | 'itinerary' {
  return type === 'HOTEL' ? 'hotel' : 'itinerary';
}

/** The page of the saved item. */
export function favouriteHref(
  favourite: Pick<Favourite, 'type' | 'targetId'>,
): string {
  const base = favourite.type === 'HOTEL' ? ROUTES.hotels : ROUTES.itineraries;
  return `${base}/${favourite.targetId}`;
}

/** What to call the item in buttons and messages. */
export function favouriteName(favourite: Favourite): string {
  if (favourite.hotel) return favourite.hotel.name;
  if (favourite.itinerary) return favourite.itinerary.title;
  return favourite.type === 'HOTEL' ? 'this hotel' : 'this itinerary';
}

export const EMPTY_TEXT: Record<
  Filter,
  { title: string; description: string }
> = {
  all: {
    title: 'No favourites yet',
    description:
      'Tap the heart on a hotel or a public itinerary to save it here.',
  },
  hotels: {
    title: 'No saved hotels',
    description: 'Tap the heart on a hotel page to save it here.',
  },
  itineraries: {
    title: 'No saved itineraries',
    description: 'Tap the heart on a public itinerary to save it here.',
  },
};
