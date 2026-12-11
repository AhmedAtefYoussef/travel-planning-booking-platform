/**
 * GEN-15: the one-line summary phones show instead of the full hotel search form once there are
 * results, e.g. "Cairo · Mon, Mar 1, 2027 to Wed, Mar 3, 2027 · 2 guests, 1 room". Pure.
 */
import { formatCalendarDate } from '@/shared/lib/format';
import type { DestinationOption } from '../ui/search-form';
import type { SearchFormValues } from './search-params';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** The name of the chosen city or country; falls back to the raw choice when it is not listed. */
export function destinationName(
  destination: string,
  destinations: readonly DestinationOption[],
): string {
  if (destination.startsWith('city:')) {
    const id = destination.slice('city:'.length);
    for (const country of destinations) {
      const city = country.cities.find((c) => c.cityId === id);
      if (city) return city.name;
    }
  }
  if (destination.startsWith('country:')) {
    const code = destination.slice('country:'.length);
    const country = destinations.find((c) => c.code === code);
    if (country) return `All of ${country.name}`;
  }
  return destination;
}

/** The parts in reading order: destination, dates, guests and rooms. */
export function summaryParts(
  values: SearchFormValues,
  destinations: readonly DestinationOption[],
): string[] {
  return [
    destinationName(values.destination, destinations),
    `${formatCalendarDate(values.checkIn)} to ${formatCalendarDate(values.checkOut)}`,
    `${plural(values.guests, 'guest', 'guests')}, ${plural(values.rooms, 'room', 'rooms')}`,
  ];
}

/** The same summary as plain text (what sighted users see). */
export function searchSummary(
  values: SearchFormValues,
  destinations: readonly DestinationOption[],
): string {
  return summaryParts(values, destinations).join(' · ');
}
