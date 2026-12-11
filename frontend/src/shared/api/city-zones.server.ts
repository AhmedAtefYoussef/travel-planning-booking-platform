import 'server-only';
import { cacheLife } from 'next/cache';
import createClient from 'openapi-fetch';
import { readServerEnv } from '@/shared/config/env';
import type { paths } from './types';

/** The API refuses page numbers above this; the seeded list is a handful of pages. */
const MAX_PAGES = 50;

/**
 * Each city's IANA time zone (GEN-06), for pages that name the zone of a hotel or of an itinerary
 * day. Cities carry no zone of their own: the zone is the one of the city's airports, which is how
 * the API itself finds a hotel's local date (a city without an airport is absent). Read page by page
 * from the public GET /api/airports; reference data loaded at setup, so cached for hours and shared
 * by all visitors, with no cookies sent. A failed load throws, so a failure is never cached.
 */
export async function listCityTimeZones(): Promise<Record<string, string>> {
  'use cache';
  cacheLife('hours');
  const api = createClient<paths>({ baseUrl: readServerEnv().BACKEND_URL });
  const zones: Record<string, string> = {};
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data } = await api.GET('/api/airports', {
      params: { query: { page } },
    });
    if (!data) throw new Error('Could not load the airport list');
    for (const { cityId, timeZone } of data.items ?? []) {
      zones[cityId] ??= timeZone;
    }
    if (page >= data.totalPages) break;
  }
  return zones;
}

/** One city's zone, or null when it is unknown or the list could not be loaded (the page then says "local time"). */
export async function cityTimeZone(cityId: string): Promise<string | null> {
  try {
    return (await listCityTimeZones())[cityId] ?? null;
  } catch {
    return null;
  }
}
