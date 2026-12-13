import { describe, expect, it } from 'vitest';
import { bookingCreatedDate, bookingTravelDates } from './bookings-format';
import type { AdminBooking } from './types';

const flight: AdminBooking = {
  id: '6730c5f1e4b0a1b2c3d4e5f6',
  type: 'FLIGHT',
  reference: 'FL-7K3M9QX2',
  status: 'CONFIRMED',
  user: { id: 'u1', name: 'Mona Adel', email: 'mona@example.com' },
  provider: { type: 'AIRLINE', id: 'a1', name: 'EgyptAir' },
  summary: 'MS901 CAI -> DXB',
  startsAt: '2028-06-01T08:00:00.000Z',
  endsAt: '2028-06-01T12:30:00.000Z',
  checkIn: null,
  checkOut: null,
  totalMinor: 115000,
  currency: 'EGP',
  createdAt: '2028-05-01T10:15:30.000Z',
};

describe('bookingTravelDates', () => {
  it('shows each end of a flight in its airport local time when the zones are known (GEN-06)', () => {
    const text = bookingTravelDates({
      ...flight,
      startsAtTimeZone: 'Africa/Cairo',
      endsAtTimeZone: 'Asia/Dubai',
    });
    // 08:00Z is 11:00 in Cairo (UTC+3: Egypt observes summer time), 12:30Z is 16:30 in Dubai (UTC+4).
    expect(text).toContain('11:00');
    expect(text).toContain('16:30');
    expect(text).not.toContain('UTC');
  });

  it('labels the end with UTC when only the other zone is known', () => {
    const text = bookingTravelDates({
      ...flight,
      startsAtTimeZone: 'Africa/Cairo',
    });
    expect(text).toContain('11:00');
    expect(text).toContain('12:30 UTC');
  });

  it('shows departure and arrival in UTC for a flight without zones', () => {
    const text = bookingTravelDates(flight);
    expect(text).toContain('08:00');
    expect(text).toContain('12:30');
    expect(text).toContain('UTC');
  });

  it('shows the check-in and check-out days for a hotel', () => {
    const text = bookingTravelDates({
      ...flight,
      type: 'HOTEL',
      checkIn: '2028-06-01',
      checkOut: '2028-06-04',
    });
    expect(text).toMatch(/^Thu.*2028 – Sun.*2028$/);
    expect(text).toContain('Jun');
  });
});

describe('bookingCreatedDate', () => {
  it('shows the UTC day without a time', () => {
    const text = bookingCreatedDate(flight);
    expect(text).toMatch(/^Mon/);
    expect(text).toContain('May');
    expect(text).not.toContain(':');
  });
});
