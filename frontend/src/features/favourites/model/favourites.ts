/** Favourites (BON-02): tabs, list URLs and labels. Pure, no React. */
import type { Schemas } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';

export type FavouriteType = Schemas['FavouriteStateDto']['type'];
export type FavouriteItem = Schemas['FavouriteItemDto'];

export const TABS = ['hotels', 'itineraries'] as const;
export type Tab = (typeof TABS)[number];

export const TAB_LABELS: Record<Tab, string> = {
  hotels: 'Hotels',
  itineraries: 'Itineraries',
};

export const TAB_TYPE: Record<Tab, FavouriteType> = {
  hotels: 'HOTEL',
  itineraries: 'ITINERARY',
};

export interface ListParams {
  tab: Tab;
  page: number;
}

type RawQuery = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** `?tab=itineraries&page=2`; anything unexpected falls back to the first page of Hotels. */
export function parseListParams(query: RawQuery): ListParams {
  const tab: Tab =
    first(query.tab) === 'itineraries' ? 'itineraries' : 'hotels';
  const raw = Number(first(query.page));
  const page = Number.isInteger(raw) && raw >= 1 && raw <= 100_000 ? raw : 1;
  return { tab, page };
}

/** The first tab and page keep the bare path, so each page has one canonical URL. */
export function listHref({ tab, page }: ListParams): string {
  const query = new URLSearchParams();
  if (tab !== 'hotels') query.set('tab', tab);
  if (page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `${ROUTES.favourites}?${qs}` : ROUTES.favourites;
}

export function hotelPath(id: string): string {
  return `${ROUTES.hotels}/${encodeURIComponent(id)}`;
}

/** The toggle keeps one name and reports its state with aria-pressed. */
export function favouriteLabel(name: string): string {
  return `Save ${name} to favourites`;
}
