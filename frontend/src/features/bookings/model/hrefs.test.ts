import { describe, expect, it } from 'vitest';
import {
  bookingsHref,
  canDownloadETicket,
  eTicketUrl,
  flightBookingPath,
  groupTabHref,
  hotelBookingPath,
  kindTabHref,
  pageHref,
  rowHref,
} from './hrefs';
import type { ListParams } from './params';

const current: ListParams = { kind: 'hotels', group: 'PAST', page: 4 };

describe('bookingsHref', () => {
  it('leaves page 1 out', () => {
    expect(bookingsHref({ kind: 'flights', group: 'UPCOMING', page: 1 })).toBe(
      '/bookings?kind=flights&group=UPCOMING',
    );
  });

  it('adds page after 1', () => {
    expect(bookingsHref(current)).toBe(
      '/bookings?kind=hotels&group=PAST&page=4',
    );
  });
});

describe('tabs and pagination', () => {
  it('kind tab keeps the group and resets the page', () => {
    expect(kindTabHref(current, 'flights')).toBe(
      '/bookings?kind=flights&group=PAST',
    );
  });

  it('group tab keeps the kind and resets the page', () => {
    expect(groupTabHref(current, 'CANCELLED')).toBe(
      '/bookings?kind=hotels&group=CANCELLED',
    );
  });

  it('pagination keeps kind and group', () => {
    expect(pageHref(current, 5)).toBe(
      '/bookings?kind=hotels&group=PAST&page=5',
    );
    expect(pageHref(current, 1)).toBe('/bookings?kind=hotels&group=PAST');
  });
});

describe('paths', () => {
  it('builds the detail paths backend notifications use', () => {
    expect(flightBookingPath('abc')).toBe('/bookings/flights/abc');
    expect(hotelBookingPath('abc')).toBe('/bookings/hotels/abc');
  });

  it('encodes ids', () => {
    expect(flightBookingPath('a/b')).toBe('/bookings/flights/a%2Fb');
    expect(eTicketUrl('a/b')).toBe('/api/flight-bookings/a%2Fb/e-ticket');
  });
});

describe('rowHref', () => {
  it('sends a pending hold to checkout', () => {
    expect(rowHref('flights', { id: 'f1', status: 'PENDING_PAYMENT' })).toBe(
      '/checkout/flight/f1',
    );
    expect(rowHref('hotels', { id: 'h1', status: 'PENDING_PAYMENT' })).toBe(
      '/checkout/hotel/h1',
    );
  });

  it('sends every other status to the detail page', () => {
    expect(rowHref('flights', { id: 'f1', status: 'CONFIRMED' })).toBe(
      '/bookings/flights/f1',
    );
    expect(rowHref('hotels', { id: 'h1', status: 'CANCELLED' })).toBe(
      '/bookings/hotels/h1',
    );
  });
});

describe('canDownloadETicket', () => {
  it.each([
    ['CONFIRMED', true],
    ['COMPLETED', true],
    ['PENDING_PAYMENT', false],
    ['EXPIRED', false],
    ['CANCELLED', false],
  ] as const)('%s -> %s', (status, expected) => {
    expect(canDownloadETicket(status)).toBe(expected);
  });
});
