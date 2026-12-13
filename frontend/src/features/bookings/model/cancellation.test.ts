import { describe, expect, it } from 'vitest';
import {
  canCancelFlight,
  canCancelHotel,
  cancelErrorMessage,
  cancelSuccessMessage,
  describeQuote,
  isBlockedStatus,
  todayInZone,
} from './cancellation';
import type { RefundQuote } from './types';

const NOW = new Date('2027-06-10T22:30:00.000Z');

const flight = (status: string, departures: string[]) => ({
  status: status as 'CONFIRMED',
  segments: departures.map((departureUtc) => ({ departureUtc })) as never,
});

describe('todayInZone', () => {
  it('uses the calendar day of the zone', () => {
    expect(todayInZone(NOW, 'UTC')).toBe('2027-06-10');
    expect(todayInZone(NOW, 'Africa/Cairo')).toBe('2027-06-11');
  });

  it('falls back to UTC for an unknown zone', () => {
    expect(todayInZone(NOW, 'Not/AZone')).toBe('2027-06-10');
  });
});

describe('canCancelFlight', () => {
  it('needs a confirmed booking whose first departure is ahead', () => {
    expect(
      canCancelFlight(flight('CONFIRMED', ['2027-06-11T08:00:00.000Z']), NOW),
    ).toBe(true);
  });

  it('is false once the first departure has passed', () => {
    expect(
      canCancelFlight(
        flight('CONFIRMED', [
          '2027-06-20T08:00:00.000Z',
          '2027-06-10T08:00:00.000Z',
        ]),
        NOW,
      ),
    ).toBe(false);
  });

  it.each(['PENDING_PAYMENT', 'COMPLETED', 'CANCELLED', 'EXPIRED'])(
    'is false for %s',
    (status) => {
      expect(
        canCancelFlight(flight(status, ['2027-12-01T08:00:00.000Z']), NOW),
      ).toBe(false);
    },
  );

  it('is false without segments', () => {
    expect(canCancelFlight(flight('CONFIRMED', []), NOW)).toBe(false);
  });
});

describe('canCancelHotel', () => {
  const stay = (status: string, checkIn: string) => ({
    status: status as 'CONFIRMED',
    checkIn,
    timeZone: 'UTC',
  });

  it('is true for a confirmed stay that has not begun', () => {
    expect(canCancelHotel(stay('CONFIRMED', '2027-06-12'), NOW)).toBe(true);
  });

  it('is false on the check-in day itself: the API refuses once it has begun (HTL-21)', () => {
    expect(canCancelHotel(stay('CONFIRMED', '2027-06-10'), NOW)).toBe(false);
    // 22:30 UTC is already the next day in Cairo, so a 2027-06-11 check-in has begun there.
    expect(
      canCancelHotel(
        { ...stay('CONFIRMED', '2027-06-11'), timeZone: 'Africa/Cairo' },
        NOW,
      ),
    ).toBe(false);
    expect(
      canCancelHotel(
        { ...stay('CONFIRMED', '2027-06-11'), timeZone: 'UTC' },
        NOW,
      ),
    ).toBe(true);
  });

  it('is false after the check-in day or for other statuses', () => {
    expect(canCancelHotel(stay('CONFIRMED', '2027-06-09'), NOW)).toBe(false);
    expect(canCancelHotel(stay('CANCELLED', '2027-07-01'), NOW)).toBe(false);
    expect(canCancelHotel(stay('COMPLETED', '2027-07-01'), NOW)).toBe(false);
  });
});

const quote = (over: Partial<RefundQuote>): RefundQuote => ({
  amountMinor: 60000,
  currency: 'USD',
  refundPercent: 50,
  tierApplied: { daysBefore: 7, refundPercent: 50 },
  daysBefore: 9,
  ...over,
});

describe('describeQuote', () => {
  it('shows amount, percent, tier and next steps for a refund', () => {
    const text = describeQuote(quote({}), 'flights');
    expect(text.hasRefund).toBe(true);
    expect(text.headline).toBe(
      'You will get $600.00 back (50% of what you paid).',
    );
    expect(text.tier).toBe(
      'Tier applied: 7 or more days before departure: 50%.',
    );
    expect(text.next).toContain('refund is sent');
  });

  it('names check-in for hotels', () => {
    expect(describeQuote(quote({}), 'hotels').tier).toContain('check-in');
  });

  it('says no refund applies at 0%', () => {
    const text = describeQuote(
      quote({ amountMinor: 0, refundPercent: 0, tierApplied: null }),
      'hotels',
    );
    expect(text.hasRefund).toBe(false);
    expect(text.headline).toContain('No refund applies');
    expect(text.tier).toContain('none');
    expect(text.next).toContain('Nothing is returned');
  });
});

describe('cancelSuccessMessage', () => {
  it('mentions the refund when there is one', () => {
    expect(cancelSuccessMessage({ amountMinor: 1000, currency: 'USD' })).toBe(
      'Booking cancelled. A refund of $10.00 is on its way.',
    );
  });

  it.each([null, undefined])('says no refund for %s', (refund) => {
    expect(cancelSuccessMessage(refund)).toContain('No refund applies');
  });
});

describe('cancelErrorMessage', () => {
  it.each([
    [409, 'BOOKING_NOT_CONFIRMED', 'not confirmed'],
    [409, 'CANCELLATION_WINDOW_CLOSED', 'window has closed'],
    [409, 'CONFLICT', 'changed'],
    [409, undefined, 'changed'],
    [404, 'NOT_FOUND', 'could not find'],
    [0, undefined, 'could not reach'],
    [429, undefined, 'Too many'],
    [503, undefined, 'servers had a problem'],
    [400, undefined, 'could not cancel'],
  ] as const)('%i %s', (status, code, text) => {
    expect(cancelErrorMessage(status, code)).toContain(text);
  });
});

describe('isBlockedStatus', () => {
  it('blocks confirming on 409 and 404 only', () => {
    expect(isBlockedStatus(409)).toBe(true);
    expect(isBlockedStatus(404)).toBe(true);
    expect(isBlockedStatus(500)).toBe(false);
    expect(isBlockedStatus(0)).toBe(false);
  });
});
