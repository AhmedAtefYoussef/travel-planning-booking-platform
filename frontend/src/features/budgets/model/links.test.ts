import { describe, expect, it } from 'vitest';
import type { Schemas } from '@/shared/api/types';
import {
  bookingOptionValue,
  isLinkableStatus,
  linkableBookings,
  parseBookingOption,
} from './links';

type FlightRow = Schemas['MyFlightBookingDto'];
type HotelRow = Schemas['MyHotelReservationDto'];

const flight = (over: Partial<FlightRow> = {}) =>
  ({
    id: 'f1',
    reference: 'FLT-ABC123',
    status: 'CONFIRMED',
    segments: [
      { from: 'CAI', to: 'CDG' },
      { from: 'CDG', to: 'CAI' },
    ],
    totalMinor: 1250000,
    currency: 'EGP',
    ...over,
  }) as FlightRow;
const hotel = (over: Partial<HotelRow> = {}) =>
  ({
    id: 'h1',
    reference: 'HTL-XYZ789',
    status: 'COMPLETED',
    hotelName: 'Seine View',
    checkIn: '2027-03-02',
    checkOut: '2027-03-05',
    nights: 3,
    totalMinor: 36000,
    currency: 'EUR',
    ...over,
  }) as HotelRow;

describe('linked bookings model (ITN-27)', () => {
  it('links only Confirmed or Completed bookings', () => {
    expect(isLinkableStatus('CONFIRMED')).toBe(true);
    expect(isLinkableStatus('COMPLETED')).toBe(true);
    for (const status of ['PENDING_PAYMENT', 'EXPIRED', 'CANCELLED']) {
      expect(isLinkableStatus(status)).toBe(false);
    }
  });

  it('lists flights then hotels, each once, labelled with route or stay and price', () => {
    const list = linkableBookings(
      [
        flight(),
        flight(), // the same trip in the upcoming and past lists
        flight({ id: 'f2', status: 'PENDING_PAYMENT' }),
      ],
      [hotel(), hotel({ id: 'h2', status: 'CANCELLED' })],
    );
    expect(list.map((b) => `${b.type}:${b.id}`)).toEqual([
      'FLIGHT:f1',
      'HOTEL:h1',
    ]);
    expect(list[0]?.label).toMatch(/^Flight FLT-ABC123 · CAI → CDG · /);
    expect(list[0]?.label).toContain('12,500.00');
    expect(list[1]?.label).toMatch(/^Seine View · .*3 nights · /);
  });

  it('round-trips the picker value, and rejects anything else', () => {
    const value = bookingOptionValue({ type: 'HOTEL', id: 'h1' });
    expect(parseBookingOption(value)).toEqual({
      type: 'HOTEL',
      bookingId: 'h1',
    });
    expect(parseBookingOption('TRAIN:x')).toBeNull();
    expect(parseBookingOption('FLIGHT:')).toBeNull();
    expect(parseBookingOption('')).toBeNull();
  });
});
