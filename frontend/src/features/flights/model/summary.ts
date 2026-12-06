/**
 * GEN-15: the one-line summary phones show instead of the full search form once there are results,
 * e.g. "CAI → DXB · Mon, Mar 1, 2027 · 2 adults, 1 child · Any cabin". Pure.
 */
import { formatCalendarDate } from '@/shared/lib/format';
import { CABIN_LABELS, type SearchFormValues } from './search-params';

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function passengersText(
  values: Pick<SearchFormValues, 'adults' | 'children' | 'infants'>,
): string {
  return [
    plural(values.adults, 'adult', 'adults'),
    values.children ? plural(values.children, 'child', 'children') : null,
    values.infants ? plural(values.infants, 'infant', 'infants') : null,
  ]
    .filter(Boolean)
    .join(', ');
}

export function searchSummary(values: SearchFormValues): string {
  const round = values.trip === 'round';
  return [
    `${values.from} ${round ? '⇄' : '→'} ${values.to}`,
    round
      ? `${formatCalendarDate(values.depart)} to ${formatCalendarDate(values.return)}`
      : formatCalendarDate(values.depart),
    passengersText(values),
    values.cabin ? CABIN_LABELS[values.cabin] : 'Any cabin',
  ].join(' · ');
}
