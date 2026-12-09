import { describe, expect, it } from 'vitest';
import { defaultValues } from './search-params';
import { passengersText, searchSummary } from './summary';

const base = {
  ...defaultValues(new Date('2027-02-20T12:00:00Z')),
  from: 'CAI',
  to: 'DXB',
  depart: '2027-03-01',
};

describe('searchSummary (GEN-15)', () => {
  it('summarises a one-way search in one line', () => {
    expect(searchSummary(base)).toBe(
      'CAI → DXB · Mon, Mar 1, 2027 · 1 adult · Any cabin',
    );
  });

  it('summarises a round trip with both dates, every passenger type and the cabin', () => {
    expect(
      searchSummary({
        ...base,
        trip: 'round',
        return: '2027-03-08',
        adults: 2,
        children: 1,
        infants: 2,
        cabin: 'BUSINESS',
      }),
    ).toBe(
      'CAI ⇄ DXB · Mon, Mar 1, 2027 to Mon, Mar 8, 2027 · 2 adults, 1 child, 2 infants · Business',
    );
  });

  it('leaves out passenger types with nobody', () => {
    expect(passengersText({ adults: 3, children: 0, infants: 1 })).toBe(
      '3 adults, 1 infant',
    );
  });
});
