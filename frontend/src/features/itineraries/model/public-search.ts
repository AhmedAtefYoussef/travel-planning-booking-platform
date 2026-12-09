import { ROUTES } from '@/shared/config/routes';
import { MAX_DAYS } from './day-plan';
import { parsePageParam } from './page-param';

/** ITN-21: the public search filters, as sent to GET /api/itineraries/public/search. */
export type PublicSearch = {
  q?: string;
  country?: string;
  city?: string;
  minDays?: number;
  maxDays?: number;
  page: number;
};

export type PublicSearchField =
  'q' | 'country' | 'city' | 'minDays' | 'maxDays';
export type PublicSearchErrors = Partial<Record<PublicSearchField, string>>;

/** Select value meaning "no filter" (a select option cannot have an empty value). */
export const ANY = 'any';
export const KEYWORD_MAX = 100;

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function days(raw: string, label: string): { value?: number; error?: string } {
  if (raw === '') return {};
  if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > MAX_DAYS)
    return { error: `${label} must be a whole number from 1 to ${MAX_DAYS}.` };
  return { value: Number(raw) };
}

/**
 * Reads the search from the page URL. Valid filters are kept; invalid ones get a message for their
 * field and are left out, so a hand-edited URL never turns into a failed request. The API checks
 * the same rules again (GEN-13).
 */
export function parsePublicSearch(params: Params): {
  search: PublicSearch;
  errors: PublicSearchErrors;
  /** What the traveller typed, so an invalid value can be shown again next to its message. */
  raw: Record<PublicSearchField, string>;
} {
  const errors: PublicSearchErrors = {};
  const search: PublicSearch = { page: parsePageParam(params.page) };

  const q = first(params.q);
  if (q.length > KEYWORD_MAX)
    errors.q = `Use at most ${KEYWORD_MAX} characters.`;
  else if (q) search.q = q;

  const country = first(params.country).toUpperCase();
  if (country && country !== ANY.toUpperCase()) {
    if (/^[A-Z]{2}$/.test(country)) search.country = country;
    else errors.country = 'Choose a country from the list.';
  }

  const city = first(params.city).toLowerCase();
  if (city && city !== ANY) {
    if (/^[a-z0-9_-]{1,64}$/.test(city)) search.city = city;
    else errors.city = 'Choose a city from the list.';
  }

  const min = days(first(params.minDays), 'Minimum days');
  const max = days(first(params.maxDays), 'Maximum days');
  if (min.error) errors.minDays = min.error;
  else if (min.value !== undefined) search.minDays = min.value;
  if (max.error) errors.maxDays = max.error;
  else if (max.value !== undefined) search.maxDays = max.value;
  if (
    search.minDays !== undefined &&
    search.maxDays !== undefined &&
    search.maxDays < search.minDays
  ) {
    errors.maxDays = 'Maximum days cannot be less than minimum days.';
    delete search.maxDays;
  }

  const raw = {
    q: first(params.q),
    country: first(params.country),
    city: first(params.city),
    minDays: first(params.minDays),
    maxDays: first(params.maxDays),
  };
  return { search, errors, raw };
}

/** True when any filter (not just the page) is set. */
export function hasFilters(search: PublicSearch): boolean {
  return (
    search.q !== undefined ||
    search.country !== undefined ||
    search.city !== undefined ||
    search.minDays !== undefined ||
    search.maxDays !== undefined
  );
}

/** The search page URL for these filters and a page (page 1 is left out: one canonical URL). */
export function publicSearchHref(search: PublicSearch, page = 1): string {
  const params = new URLSearchParams();
  if (search.q) params.set('q', search.q);
  if (search.country) params.set('country', search.country);
  if (search.city) params.set('city', search.city);
  if (search.minDays !== undefined)
    params.set('minDays', String(search.minDays));
  if (search.maxDays !== undefined)
    params.set('maxDays', String(search.maxDays));
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `${ROUTES.itineraries}?${query}` : ROUTES.itineraries;
}

/** The query for the API: only the filters that are set. */
export function toSearchQuery(search: PublicSearch) {
  return {
    page: search.page,
    ...(search.q ? { q: search.q } : {}),
    ...(search.country ? { country: search.country } : {}),
    ...(search.city ? { city: search.city } : {}),
    ...(search.minDays !== undefined ? { minDays: search.minDays } : {}),
    ...(search.maxDays !== undefined ? { maxDays: search.maxDays } : {}),
  };
}

/** The cache tag of one public itinerary page, refreshed whenever its owner changes it. */
export function publicItineraryTag(id: string): string {
  return `itinerary-${id}`;
}
