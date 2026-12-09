import type { Schemas } from '@/shared/api/types';

export type CategoryTotals = Schemas['CategoryTotalsDto'];
export type BudgetCategory = keyof CategoryTotals;

/** The order categories are shown in (ITN-14), with intercity transport (ITN-16) last. */
export const CATEGORIES = [
  'FOOD',
  'ACCOMMODATION',
  'IN_CITY_TRANSPORT',
  'ACTIVITIES',
  'INTERCITY_TRANSPORT',
] as const satisfies readonly BudgetCategory[];

export const CATEGORY_LABELS: Record<BudgetCategory, string> = {
  FOOD: 'Food',
  ACCOMMODATION: 'Accommodation',
  IN_CITY_TRANSPORT: 'In-city transport',
  ACTIVITIES: 'Activities',
  INTERCITY_TRANSPORT: 'Intercity transport',
};

/** One row per category, in display order, for a totals table. */
export function categoryRows(totals: CategoryTotals) {
  return CATEGORIES.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    amountMinor: totals[category],
  }));
}
