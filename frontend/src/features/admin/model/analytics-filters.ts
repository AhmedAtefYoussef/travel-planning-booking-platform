/** Filters of the admin analytics (BON-01): parsed from the URL, dropped when invalid. */
import { z } from 'zod';
import { ROUTES } from '@/shared/config/routes';
import {
  RANGE_ERROR,
  firstParam,
  isBackwardsRange,
  withParams,
  ymdSchema,
  type RawQuery,
} from './search-params';

export const ANALYTICS_TYPES = ['airline', 'hotel'] as const;
export type AnalyticsType = (typeof ANALYTICS_TYPES)[number];

export const ANALYTICS_TYPE_LABELS: Record<AnalyticsType, string> = {
  airline: 'Airlines',
  hotel: 'Hotels',
};

/** The API accepts a period of at most 366 days, both ends included. */
export const ANALYTICS_MAX_DAYS = 366;
export const TOO_LONG_ERROR = `The period may cover at most ${ANALYTICS_MAX_DAYS} days.`;

export type AnalyticsFilters = {
  type?: AnalyticsType;
  from?: string;
  to?: string;
};

export type ParsedAnalyticsQuery = {
  /** What the form shows: every valid value, even an invalid range. */
  filters: AnalyticsFilters;
  /** What is sent to the API: no dates when the range is backwards or too long. */
  apiFilters: AnalyticsFilters;
  /** Inline message for the "to" field; the API is not called with the dates then. */
  rangeError?: string;
};

const schema = z.object({
  type: z.enum(ANALYTICS_TYPES).optional().catch(undefined),
  from: ymdSchema.optional().catch(undefined),
  to: ymdSchema.optional().catch(undefined),
});

/** Days from `from` to `to`, both included (UTC calendar days). */
export function periodDays(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

export function parseAnalyticsQuery(query: RawQuery): ParsedAnalyticsQuery {
  const filters = schema.parse({
    type: firstParam(query, 'type'),
    from: firstParam(query, 'from'),
    to: firstParam(query, 'to'),
  });
  const { from, to } = filters;
  const rangeError = isBackwardsRange(from, to)
    ? RANGE_ERROR
    : from && to && periodDays(from, to) > ANALYTICS_MAX_DAYS
      ? TOO_LONG_ERROR
      : undefined;
  if (!rangeError) return { filters, apiFilters: filters };
  return { filters, apiFilters: { type: filters.type }, rangeError };
}

/** Link to the analytics with the given filters. */
export function analyticsHref(filters: AnalyticsFilters = {}): string {
  return withParams(ROUTES.adminAnalytics, { ...filters });
}
