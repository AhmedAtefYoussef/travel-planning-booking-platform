import { describe, expect, it } from 'vitest';
import {
  BOOKING_STATUSES,
  bookingsHref,
  parseBookingsQuery,
} from './bookings-filters';
import { RANGE_ERROR } from './search-params';

describe('parseBookingsQuery', () => {
  it('returns no filters and page 1 for an empty query', () => {
    const parsed = parseBookingsQuery({});
    expect(parsed.filters).toEqual({
      type: undefined,
      status: undefined,
      from: undefined,
      to: undefined,
    });
    expect(parsed.page).toBe(1);
    expect(parsed.rangeError).toBeUndefined();
  });

  it('keeps valid values', () => {
    const parsed = parseBookingsQuery({
      type: 'HOTEL',
      status: 'CONFIRMED',
      from: '2028-06-01',
      to: '2028-06-30',
      page: '3',
    });
    expect(parsed.filters).toEqual({
      type: 'HOTEL',
      status: 'CONFIRMED',
      from: '2028-06-01',
      to: '2028-06-30',
    });
    expect(parsed.apiFilters).toEqual(parsed.filters);
    expect(parsed.page).toBe(3);
  });

  it.each(BOOKING_STATUSES)('accepts status %s', (status) => {
    expect(parseBookingsQuery({ status }).filters.status).toBe(status);
  });

  it('drops invalid values instead of failing', () => {
    const parsed = parseBookingsQuery({
      type: 'CAR',
      status: 'confirmed',
      from: '2028-02-31',
      to: 'tomorrow',
      page: '0',
    });
    expect(parsed.filters.type).toBeUndefined();
    expect(parsed.filters.status).toBeUndefined();
    expect(parsed.filters.from).toBeUndefined();
    expect(parsed.filters.to).toBeUndefined();
    expect(parsed.page).toBe(1);
  });

  it.each(['abc', '-2', '1.5', '100001', ''])(
    'falls back from page %j',
    (p) => {
      expect(parseBookingsQuery({ page: p }).page).toBe(1);
    },
  );

  it('uses the first value of a repeated param', () => {
    expect(parseBookingsQuery({ type: ['FLIGHT', 'HOTEL'] }).filters.type).toBe(
      'FLIGHT',
    );
  });

  it('flags a backwards range and keeps the dates out of the API filters', () => {
    const parsed = parseBookingsQuery({
      type: 'FLIGHT',
      from: '2028-06-30',
      to: '2028-06-01',
    });
    expect(parsed.rangeError).toBe(RANGE_ERROR);
    expect(parsed.filters.from).toBe('2028-06-30');
    expect(parsed.filters.to).toBe('2028-06-01');
    expect(parsed.apiFilters).toEqual({ type: 'FLIGHT', status: undefined });
  });

  it('accepts a one-day range', () => {
    const parsed = parseBookingsQuery({ from: '2028-06-01', to: '2028-06-01' });
    expect(parsed.rangeError).toBeUndefined();
  });
});

describe('bookingsHref', () => {
  it('is the bare path with no filters', () => {
    expect(bookingsHref({})).toBe('/admin/bookings');
  });

  it('keeps filters and leaves page 1 implicit', () => {
    expect(bookingsHref({ type: 'HOTEL', status: 'CANCELLED' }, 1)).toBe(
      '/admin/bookings?type=HOTEL&status=CANCELLED',
    );
  });

  it('adds the page after page 1', () => {
    expect(bookingsHref({ from: '2028-06-01' }, 2)).toBe(
      '/admin/bookings?from=2028-06-01&page=2',
    );
  });
});
