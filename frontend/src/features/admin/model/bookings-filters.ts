/** Filters of the admin bookings list (ACC-17): parsed from the URL, dropped when invalid. */
import { z } from 'zod';
import { ROUTES } from '@/shared/config/routes';
import type { BookingStatus } from '@/shared/ui/status-badge';
import {
  RANGE_ERROR,
  firstParam,
  isBackwardsRange,
  pageSchema,
  withParams,
  ymdSchema,
  type RawQuery,
} from './search-params';

export const BOOKING_TYPES = ['FLIGHT', 'HOTEL'] as const;
export type AdminBookingType = (typeof BOOKING_TYPES)[number];

export const BOOKING_TYPE_LABELS: Record<AdminBookingType, string> = {
  FLIGHT: 'Flight',
  HOTEL: 'Hotel',
};

export const BOOKING_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'COMPLETED',
  'EXPIRED',
  'CANCELLED',
] as const satisfies readonly BookingStatus[];

export type BookingFilters = {
  type?: AdminBookingType;
  status?: BookingStatus;
  from?: string;
  to?: string;
};

export type ParsedBookingsQuery = {
  /** What the form shows: every valid value, even a backwards date range. */
  filters: BookingFilters;
  /** What is sent to the API and kept in page links: no dates when the range is backwards. */
  apiFilters: BookingFilters;
  page: number;
  /** Inline message for the "to" field; the API is not called with the dates then. */
  rangeError?: string;
};

const schema = z.object({
  type: z.enum(BOOKING_TYPES).optional().catch(undefined),
  status: z.enum(BOOKING_STATUSES).optional().catch(undefined),
  from: ymdSchema.optional().catch(undefined),
  to: ymdSchema.optional().catch(undefined),
  page: pageSchema,
});

export function parseBookingsQuery(query: RawQuery): ParsedBookingsQuery {
  const { page, ...filters } = schema.parse({
    type: firstParam(query, 'type'),
    status: firstParam(query, 'status'),
    from: firstParam(query, 'from'),
    to: firstParam(query, 'to'),
    page: firstParam(query, 'page'),
  });
  if (!isBackwardsRange(filters.from, filters.to))
    return { filters, apiFilters: filters, page };
  return {
    filters,
    apiFilters: { type: filters.type, status: filters.status },
    page,
    rangeError: RANGE_ERROR,
  };
}

/** Link to a page of the bookings list with the given filters. */
export function bookingsHref(filters: BookingFilters, page = 1): string {
  return withParams(ROUTES.adminBookings, { ...filters, page });
}
