import { describe, expect, it } from 'vitest';
import {
  GROUP_LABELS,
  KIND_LABELS,
  emptyCopy,
  maskDocument,
  passengerTypeLabel,
  plural,
} from './labels';
import { BOOKING_GROUPS, BOOKING_KINDS } from './params';

describe('labels', () => {
  it('labels every kind and group', () => {
    expect(BOOKING_KINDS.map((k) => KIND_LABELS[k])).toEqual([
      'Flights',
      'Hotels',
    ]);
    expect(BOOKING_GROUPS.map((g) => GROUP_LABELS[g])).toEqual([
      'Upcoming',
      'Past',
      'Cancelled',
    ]);
  });

  it('pluralises', () => {
    expect(plural(1, 'night')).toBe('1 night');
    expect(plural(3, 'night')).toBe('3 nights');
    expect(plural(2, 'child', 'children')).toBe('2 children');
  });

  it('labels passenger types', () => {
    expect(passengerTypeLabel('ADULT')).toBe('Adult');
    expect(passengerTypeLabel('CHILD')).toBe('Child');
    expect(passengerTypeLabel('INFANT')).toBe('Infant');
  });
});

describe('emptyCopy', () => {
  it.each(BOOKING_GROUPS)('has a search action for flights (%s)', (group) => {
    const copy = emptyCopy('flights', group);
    expect(copy.title).toContain('flight');
    expect(copy.actionHref).toBe('/flights');
  });

  it.each(BOOKING_GROUPS)('has a search action for hotels (%s)', (group) => {
    const copy = emptyCopy('hotels', group);
    expect(copy.title).toContain('hotel');
    expect(copy.actionHref).toBe('/hotels');
    expect(copy.actionLabel).toBe('Search hotels');
  });

  it('has a different title per group', () => {
    const titles = BOOKING_GROUPS.map((g) => emptyCopy('flights', g).title);
    expect(new Set(titles).size).toBe(3);
  });
});

describe('maskDocument', () => {
  it('keeps only the last two characters of a long number', () => {
    expect(maskDocument('A12345678')).toBe('••••78');
  });

  it('shows no character of a short number', () => {
    expect(maskDocument('AB12')).toBe('••••');
  });
});
