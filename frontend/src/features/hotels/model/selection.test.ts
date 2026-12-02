import { describe, expect, it } from 'vitest';
import { parseHotelSelection } from '@/features/checkout';
import {
  capacity,
  checkoutHref,
  parseStay,
  splitGuests,
  type PickedRoom,
} from './selection';

const NOW = new Date('2026-11-24T12:00:00Z');
const HOTEL = '6b086d10fcb9f2fbf4d641dd';
const room = (n: number, maxOccupancy: number): PickedRoom => ({
  id: `6b086d10fcb9f2fbf4d641${String(n).padStart(2, '0')}`,
  number: String(100 + n),
  type: 'Double',
  maxOccupancy,
  stayTotalMinor: 36000,
});

describe('stay on the hotel page (HTL-15)', () => {
  it('asks for dates when the URL has none', () => {
    const parsed = parseStay({}, NOW);
    expect(parsed.status).toBe('none');
    expect(parsed.status === 'none' && parsed.values.guests).toBe(2);
  });

  it('reads a complete stay', () => {
    expect(
      parseStay(
        { checkIn: '2026-12-01', checkOut: '2026-12-04', guests: '3' },
        NOW,
      ),
    ).toEqual({
      status: 'ok',
      stay: { checkIn: '2026-12-01', checkOut: '2026-12-04', guests: 3 },
    });
  });

  it('reports bad dates and guests on their fields', () => {
    const parsed = parseStay(
      { checkIn: '2026-12-04', checkOut: '2026-12-01', guests: '0' },
      NOW,
    );
    expect(parsed.status).toBe('invalid');
    if (parsed.status !== 'invalid') return;
    expect(parsed.errors.checkOut).toBeDefined();
    expect(parsed.errors.guests).toBeDefined();
  });

  it('refuses a past check-in and more than 30 nights', () => {
    for (const [checkIn, checkOut] of [
      ['2026-11-01', '2026-11-03'],
      ['2026-12-01', '2027-01-05'],
    ])
      expect(parseStay({ checkIn, checkOut }, NOW).status).toBe('invalid');
  });
});

describe('splitting guests across picked rooms', () => {
  it('gives every room one guest, then fills rooms up to capacity', () => {
    expect(splitGuests(5, [room(1, 2), room(2, 4)])).toEqual([2, 3]);
    expect(splitGuests(2, [room(1, 4)])).toEqual([2]);
  });

  it('still gives each room one guest when there are fewer guests than rooms', () => {
    expect(splitGuests(1, [room(1, 2), room(2, 2)])).toEqual([1, 1]);
  });

  it('leaves guests who do not fit for checkout to flag', () => {
    expect(splitGuests(9, [room(1, 2), room(2, 2)])).toEqual([2, 2]);
    expect(capacity([room(1, 2), room(2, 2)])).toBe(4);
  });
});

describe('checkout link (HTL-15 -> HTL-16)', () => {
  it('is read back by checkout exactly as picked', () => {
    const stay = { checkIn: '2028-03-10', checkOut: '2028-03-13', guests: 3 };
    const rooms = [room(1, 2), room(2, 2)];
    const href = checkoutHref(HOTEL, stay, rooms);
    expect(href.startsWith('/checkout/hotel?')).toBe(true);
    const params: Record<string, string | string[]> = {};
    for (const [key, value] of new URL(href, 'http://x').searchParams) {
      const prev = params[key];
      params[key] =
        prev === undefined ? value : [...([] as string[]).concat(prev), value];
    }
    expect(parseHotelSelection(params)).toEqual({
      ok: true,
      selection: {
        hotelId: HOTEL,
        checkIn: '2028-03-10',
        checkOut: '2028-03-13',
        rooms: [
          { roomId: rooms[0].id, adults: 2, childrenAges: [] },
          { roomId: rooms[1].id, adults: 1, childrenAges: [] },
        ],
      },
    });
  });
});
