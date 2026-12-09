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

export type SummaryParts = {
  from: string;
  to: string;
  round: boolean;
  /** The other details, in reading order: dates, passengers, cabin. */
  details: string[];
};

export function summaryParts(values: SearchFormValues): SummaryParts {
  const round = values.trip === 'round';
  return {
    from: values.from,
    to: values.to,
    round,
    details: [
      round
        ? `${formatCalendarDate(values.depart)} to ${formatCalendarDate(values.return)}`
        : formatCalendarDate(values.depart),
      passengersText(values),
      values.cabin ? CABIN_LABELS[values.cabin] : 'Any cabin',
    ],
  };
}

/** The same summary as plain text (what sighted users see). */
export function searchSummary(values: SearchFormValues): string {
  const { from, to, round, details } = summaryParts(values);
  return [`${from} ${round ? '⇄' : '→'} ${to}`, ...details].join(' · ');
}
