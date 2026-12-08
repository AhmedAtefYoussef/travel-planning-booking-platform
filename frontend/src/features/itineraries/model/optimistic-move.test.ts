import { describe, expect, it } from 'vitest';
import { addDays, optimisticMove } from './day-plan';
import type { Itinerary, ItineraryDay } from './days';

function day(n: number, cityId: string): ItineraryDay {
  return {
    id: `d${n}`,
    dayNumber: n,
    date: addDays('2027-03-30', n - 1),
    cityId,
    cityName: cityId.toUpperCase(),
    notes: '',
    activities: [],
  };
}

function itinerary(cities: string[]): Itinerary {
  return {
    id: 'it',
    ownerId: 'u',
    title: 'Trip',
    countries: ['EG'],
    startDate: '2027-03-30',
    endDate: null,
    visibility: 'PRIVATE',
    dayCount: cities.length,
    days: cities.map((c, i) => day(i + 1, c)),
    cityGroups: [],
    clonedFrom: null,
    createdAt: '',
    updatedAt: '',
  };
}

describe('addDays', () => {
  it('crosses month and year ends without time-zone drift', () => {
    expect(addDays('2027-03-30', 2)).toBe('2027-04-01');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-30', 0)).toBe('2027-03-30');
  });
});

describe('optimisticMove', () => {
  it('renumbers days, re-derives dates and merges consecutive cities', () => {
    // cairo, dubai, cairo -> move day 3 to position 2 -> cairo, cairo, dubai
    const next = optimisticMove(itinerary(['cairo', 'dubai', 'cairo']), {
      dayId: 'd3',
      position: 2,
    });
    expect(next.days.map((d) => [d.id, d.dayNumber, d.date])).toEqual([
      ['d1', 1, '2027-03-30'],
      ['d3', 2, '2027-03-31'],
      ['d2', 3, '2027-04-01'],
    ]);
    expect(
      next.cityGroups.map((g) => [g.cityId, g.fromDay, g.toDay, g.dayCount]),
    ).toEqual([
      ['cairo', 1, 2, 2],
      ['dubai', 3, 3, 1],
    ]);
    expect(next.cityGroups[0]).toMatchObject({
      cityName: 'CAIRO',
      startDate: '2027-03-30',
      endDate: '2027-03-31',
      subtotals: [],
    });
  });

  it('splits a group when a different city moves into it', () => {
    const next = optimisticMove(itinerary(['cairo', 'cairo', 'dubai']), {
      dayId: 'd3',
      position: 2,
    });
    expect(next.cityGroups.map((g) => g.cityId)).toEqual([
      'cairo',
      'dubai',
      'cairo',
    ]);
  });

  it('does not mutate the original itinerary', () => {
    const original = itinerary(['cairo', 'dubai']);
    const snapshot = structuredClone(original);
    optimisticMove(original, { dayId: 'd2', position: 1 });
    expect(original).toEqual(snapshot);
  });
});
