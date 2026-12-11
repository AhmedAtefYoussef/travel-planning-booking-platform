import { describe, expect, it } from 'vitest';
import { defaultValues } from './search-params';
import { destinationName, searchSummary } from './summary';

const destinations = [
  {
    code: 'EG',
    name: 'Egypt',
    cities: [{ cityId: 'cairo', name: 'Cairo' }],
  },
];

describe('hotel search summary (GEN-15)', () => {
  it('names a city, a whole country, or falls back to the raw choice', () => {
    expect(destinationName('city:cairo', destinations)).toBe('Cairo');
    expect(destinationName('country:EG', destinations)).toBe('All of Egypt');
    expect(destinationName('city:gone', destinations)).toBe('city:gone');
  });

  it('writes destination, dates, guests and rooms on one line', () => {
    const values = {
      ...defaultValues(),
      destination: 'city:cairo',
      checkIn: '2027-03-01',
      checkOut: '2027-03-03',
      guests: 1,
      rooms: 2,
    };
    expect(searchSummary(values, destinations)).toBe(
      'Cairo · Mon, Mar 1, 2027 to Wed, Mar 3, 2027 · 1 guest, 2 rooms',
    );
  });
});
