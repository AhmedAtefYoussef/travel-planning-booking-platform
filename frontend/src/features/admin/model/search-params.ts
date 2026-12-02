/**
 * URL search-param helpers shared by the admin list pages (GEN-05). Pure: no React, no fetch.
 * The filter form is a plain GET form, so the URL is the single source of truth.
 */
import { z } from 'zod';

/** Shape of Next's `searchParams` after awaiting. */
export type RawQuery = Record<string, string | string[] | undefined>;

/** The first value of a query key, trimmed; empty or missing becomes undefined. */
export function firstParam(query: RawQuery, key: string): string | undefined {
  const raw = query[key];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return value ? value : undefined;
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-31). */
export function isRealYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export const ymdSchema = z.string().refine(isRealYmd);

/** The API accepts pages 1 to 100000; anything else falls back to the first page. */
export const pageSchema = z.coerce.number().int().min(1).max(100000).catch(1);

/** The error shown next to the "to" field when the range is backwards. */
export const RANGE_ERROR = 'The end date must be on or after the start date.';

/** `to` before `from` (both already valid YYYY-MM-DD, so string order is date order). */
export function isBackwardsRange(from?: string, to?: string): boolean {
  return from !== undefined && to !== undefined && to < from;
}

/** `/path?a=1&b=2`; empty values are left out and page 1 is implicit. */
export function withParams(
  path: string,
  params: Record<string, string | number | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    if (key === 'page' && value === 1) continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
