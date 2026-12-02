/**
 * The URL is the source of truth for "My bookings" (GEN-05): `kind`, `group` and `page`. Anything
 * invalid falls back to the default instead of failing, so a stale or hand-edited link still works.
 */
import { z } from 'zod';

export const BOOKING_KINDS = ['flights', 'hotels'] as const;
export const BOOKING_GROUPS = ['UPCOMING', 'PAST', 'CANCELLED'] as const;

export type BookingKind = (typeof BOOKING_KINDS)[number];
export type BookingGroup = (typeof BOOKING_GROUPS)[number];

export interface ListParams {
  kind: BookingKind;
  group: BookingGroup;
  page: number;
}

export const DEFAULT_PARAMS: Readonly<ListParams> = {
  kind: 'flights',
  group: 'UPCOMING',
  page: 1,
};

/** Same ceiling the API validates `page` against. */
const MAX_PAGE = 100000;

const schema = z.object({
  kind: z.enum(BOOKING_KINDS).catch(DEFAULT_PARAMS.kind),
  group: z.enum(BOOKING_GROUPS).catch(DEFAULT_PARAMS.group),
  page: z.coerce.number().int().min(1).max(MAX_PAGE).catch(DEFAULT_PARAMS.page),
});

type RawQuery = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseListParams(query: RawQuery): ListParams {
  return schema.parse({
    kind: first(query.kind),
    group: first(query.group),
    page: first(query.page),
  });
}
