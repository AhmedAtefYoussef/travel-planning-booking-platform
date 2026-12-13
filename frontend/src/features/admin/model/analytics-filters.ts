/** The period of the admin analytics dashboard (BON-01): parsed from the URL, last 30 days by default. */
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

export type AnalyticsPeriod = { from: string; to: string };

export type ParsedAnalyticsQuery = {
  /** What the form shows and what is sent to the API. */
  period: AnalyticsPeriod;
  /** Inline message for the "to" field; the API is not called then. */
  rangeError?: string;
};

/** Days shown when the URL names no period, ending today. */
export const DEFAULT_DAYS = 30;

const schema = z.object({
  from: ymdSchema.optional().catch(undefined),
  to: ymdSchema.optional().catch(undefined),
});

/** YYYY-MM-DD `days` days before `ymd` (UTC calendar arithmetic). */
export function daysBefore(ymd: string, days: number): string {
  const date = new Date(`${ymd}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/**
 * Missing or invalid dates fall back to the last 30 days ending `today`: a missing `to` is today,
 * a missing `from` is 29 days before `to`. A backwards range is kept for the form, with an error.
 */
export function parseAnalyticsQuery(
  query: RawQuery,
  today: string,
): ParsedAnalyticsQuery {
  const parsed = schema.parse({
    from: firstParam(query, 'from'),
    to: firstParam(query, 'to'),
  });
  const to = parsed.to ?? today;
  const from = parsed.from ?? daysBefore(to, DEFAULT_DAYS - 1);
  const period = { from, to };
  return isBackwardsRange(from, to)
    ? { period, rangeError: RANGE_ERROR }
    : { period };
}

/** Link to the analytics dashboard for a period. */
export function analyticsHref(period: AnalyticsPeriod): string {
  return withParams(ROUTES.adminAnalytics, period);
}
