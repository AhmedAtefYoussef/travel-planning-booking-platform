import { describe, expect, it } from 'vitest';
import { flightBackHref, hotelBackHref } from './back-links';

const F1 = 'a'.repeat(24);
const C1 = 'b'.repeat(24);
const F2 = 'c'.repeat(24);
const C2 = 'd'.repeat(24);
const H = 'e'.repeat(24);

describe('checkout back links (GEN-14)', () => {
  it('returns to the outbound flight with cabin and passengers', () => {
    expect(
      flightBackHref({
        outbound: { flightId: F1, cabinId: C1 },
        counts: { ADULT: 2, CHILD: 0, INFANT: 1 },
      }),
    ).toBe(`/flights/${F1}?cabin=${C1}&adults=2&infants=1`);
  });

  it('keeps the chosen return leg for a round trip', () => {
    expect(
      flightBackHref({
        outbound: { flightId: F1, cabinId: C1 },
        return: { flightId: F2, cabinId: C2 },
        counts: { ADULT: 1, CHILD: 1, INFANT: 0 },
      }),
    ).toBe(
      `/flights/${F1}?cabin=${C1}&adults=1&children=1&leg=outbound&paired=${F2}%3A${C2}`,
    );
  });

  it('returns to the hotel with the same stay and guest count', () => {
    expect(
      hotelBackHref({
        hotelId: H,
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        rooms: [
          { roomId: F1, adults: 2, childrenAges: [5] },
          { roomId: F2, adults: 1, childrenAges: [] },
        ],
      }),
    ).toBe(
      `/hotels/${H}?checkIn=2027-01-10&checkOut=2027-01-12&guests=4&rooms=2`,
    );
  });
});
