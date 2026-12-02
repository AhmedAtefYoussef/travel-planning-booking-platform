import { describe, expect, it } from 'vitest';
import {
  cityLabel,
  dayRangeLabel,
  daysByGroup,
  pluralDays,
  type CityGroup,
  type ItineraryDay,
} from './days';

function day(dayNumber: number, cityId: string): ItineraryDay {
  return {
    id: `d${dayNumber}`,
    dayNumber,
    date: `2027-03-0${dayNumber}`,
    cityId,
    cityName: cityId,
    notes: '',
    activities: [],
  };
}

function group(cityId: string, fromDay: number, toDay: number): CityGroup {
  return {
    cityId,
    cityName: cityId,
    fromDay,
    toDay,
    startDate: `2027-03-0${fromDay}`,
    endDate: `2027-03-0${toDay}`,
    dayCount: toDay - fromDay + 1,
    subtotals: [],
  };
}

describe('daysByGroup', () => {
  it('assigns each day to the group that spans it, in day order, with 1-based indexes', () => {
    const days = [
      day(3, 'dubai'),
      day(1, 'cairo'),
      day(4, 'cairo'),
      day(2, 'cairo'),
    ];
    const groups = [
      group('cairo', 1, 2),
      group('dubai', 3, 3),
      group('cairo', 4, 4),
    ];
    const result = daysByGroup({ days, cityGroups: groups });
    expect(result.map((g) => g.index)).toEqual([1, 2, 3]);
    expect(result.map((g) => g.days.map((d) => d.dayNumber))).toEqual([
      [1, 2],
      [3],
      [4],
    ]);
  });

  it('returns no groups for an itinerary without days', () => {
    expect(daysByGroup({ days: [], cityGroups: [] })).toEqual([]);
  });
});

describe('labels', () => {
  it('falls back to the city id when the name is missing', () => {
    expect(cityLabel({ cityId: 'cairo', cityName: null })).toBe('cairo');
    expect(cityLabel({ cityId: 'cairo', cityName: 'Cairo' })).toBe('Cairo');
  });

  it('describes single and multi-day ranges', () => {
    expect(dayRangeLabel({ fromDay: 2, toDay: 2 })).toBe('Day 2');
    expect(dayRangeLabel({ fromDay: 2, toDay: 5 })).toBe('Days 2–5');
  });

  it('pluralises days', () => {
    expect(pluralDays(1)).toBe('1 day');
    expect(pluralDays(0)).toBe('0 days');
    expect(pluralDays(4)).toBe('4 days');
  });
});
