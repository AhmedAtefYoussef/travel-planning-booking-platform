/** Filters of the admin provider list (ACC-15, ACC-13): parsed from the URL, dropped when invalid. */
import { z } from 'zod';
import { ROUTES } from '@/shared/config/routes';
import { shortId } from './audit-labels';
import {
  firstParam,
  pageSchema,
  withParams,
  type RawQuery,
} from './search-params';
import type { AdminProvider } from './types';

/** Lowercase, as the API spells it in both the list filter and the PATCH path. */
export const PROVIDER_KINDS = ['airline', 'hotel'] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

export const PROVIDER_KIND_LABELS: Record<ProviderKind, string> = {
  airline: 'Airline',
  hotel: 'Hotel',
};

export const PROVIDER_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type ProviderStatusFilter = (typeof PROVIDER_STATUSES)[number];

export const PROVIDER_STATUS_LABELS: Record<ProviderStatusFilter, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
};

/** The API accepts up to 100 characters for the text search. */
export const PROVIDER_QUERY_MAX = 100;

export type ProviderFilters = {
  type?: ProviderKind;
  status?: ProviderStatusFilter;
  q?: string;
};

export type ParsedProvidersQuery = {
  filters: ProviderFilters;
  page: number;
};

const schema = z.object({
  type: z.enum(PROVIDER_KINDS).optional().catch(undefined),
  status: z.enum(PROVIDER_STATUSES).optional().catch(undefined),
  q: z.string().max(PROVIDER_QUERY_MAX).optional().catch(undefined),
  page: pageSchema,
});

export function parseProvidersQuery(query: RawQuery): ParsedProvidersQuery {
  const { page, ...filters } = schema.parse({
    type: firstParam(query, 'type')?.toLowerCase(),
    status: firstParam(query, 'status')?.toUpperCase(),
    q: firstParam(query, 'q'),
    page: firstParam(query, 'page'),
  });
  return { filters, page };
}

/** Link to a page of the provider list with the given filters. */
export function providersHref(filters: ProviderFilters, page = 1): string {
  return withParams(ROUTES.adminProviders, { ...filters, page });
}

/** `AIRLINE` -> `airline`: the spelling the PATCH path needs. */
export function providerKind(
  provider: Pick<AdminProvider, 'type'>,
): ProviderKind {
  return provider.type === 'AIRLINE' ? 'airline' : 'hotel';
}

/** Airline code, or the hotel's city (the API only sends its id) as a short reference. */
export function providerDetail(
  provider: Pick<AdminProvider, 'code' | 'cityId'>,
): string {
  if (provider.code) return provider.code;
  return provider.cityId ? `City ${shortId(provider.cityId)}` : '—';
}

/** `EgyptAir · MS` or `Nile Palace · City …a1b2c3`: how the moderator form lists a provider. */
export function providerOptionLabel(
  provider: Pick<AdminProvider, 'name' | 'code' | 'cityId'>,
): string {
  const detail = providerDetail(provider);
  return detail === '—' ? provider.name : `${provider.name} · ${detail}`;
}
