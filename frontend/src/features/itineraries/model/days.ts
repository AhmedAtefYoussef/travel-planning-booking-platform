import type { Schemas } from '@/shared/api/types';

export type Itinerary = Schemas['ItineraryDto'];
export type ItineraryDay = Schemas['ItineraryDayDto'];
export type CityGroup = Schemas['CityGroupDto'];
export type Activity = Schemas['ActivityDto'];
export type MoneyAmount = Schemas['MoneyAmountDto'];

export type GroupWithDays = {
  group: CityGroup;
  index: number;
  days: ItineraryDay[];
};

/**
 * ITN-09: pairs each city group the API computed with the days it spans (`fromDay..toDay`), in day
 * order, so the page can draw one band per group. Group boundaries, dates and subtotals all come from
 * the API (GEN-13); this only arranges them. `index` is the group's 1-based position, which the
 * ITN-25 hotel search takes as `group`.
 */
export function daysByGroup(
  itinerary: Pick<Itinerary, 'days' | 'cityGroups'>,
): GroupWithDays[] {
  const days = [...itinerary.days].sort((a, b) => a.dayNumber - b.dayNumber);
  return itinerary.cityGroups.map((group, i) => ({
    group,
    index: i + 1,
    days: days.filter(
      (d) => d.dayNumber >= group.fromDay && d.dayNumber <= group.toDay,
    ),
  }));
}

/** A city's display name, falling back to its id when the reference city is missing. */
export function cityLabel(item: {
  cityId: string;
  cityName: string | null;
}): string {
  return item.cityName ?? item.cityId;
}

/** "Day 3" or "Days 3–5" for a city group. */
export function dayRangeLabel(
  group: Pick<CityGroup, 'fromDay' | 'toDay'>,
): string {
  return group.fromDay === group.toDay
    ? `Day ${group.fromDay}`
    : `Days ${group.fromDay}–${group.toDay}`;
}

/** "1 day" / "4 days". */
export function pluralDays(count: number): string {
  return `${count} ${count === 1 ? 'day' : 'days'}`;
}
