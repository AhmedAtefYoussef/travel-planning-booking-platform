import type { Schemas } from '@/shared/api/types';
import type { CityGroup } from './days';

/**
 * ITN-18: a city group's subtotal in the user's preferred currency, taken from the budget summary
 * (which converts with the newest cached daily rate). `rateDate` is the day of the oldest rate used,
 * or null when nothing needed converting.
 */
export type ConvertedSubtotal = {
  amountMinor: number;
  currency: string;
  rateDate: string | null;
};

/** The budget summary and the itinerary describe a group by the same day range, so that pairs them. */
export function groupKey(group: Pick<CityGroup, 'fromDay' | 'toDay'>): string {
  return `${group.fromDay}-${group.toDay}`;
}

/** Each of the budget summary's city groups by its day range. */
export function convertedSubtotals(
  summary: Schemas['BudgetSummaryDto'],
): Map<string, ConvertedSubtotal> {
  return new Map(
    summary.byCityGroup.map((g) => [
      groupKey(g),
      {
        amountMinor: g.totalMinor,
        currency: summary.currency,
        rateDate: summary.rateDate,
      },
    ]),
  );
}
