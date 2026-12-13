import { Types } from 'mongoose';
import { BudgetCategory, BudgetEntry } from './schemas/budget-entry.schema';
import { TransportCost, TransportMode } from './schemas/transport-cost.schema';

/**
 * Pure budget rules (ITN-14 entries, ITN-16 transport costs, ITN-18 summary): no database, no HTTP.
 * `BudgetsService` loads the rows and checks ownership; the shaping and grouping live here.
 */

/** Summary buckets: the four ITN-14 categories plus intercity transport (ITN-16). */
export const INTERCITY_TRANSPORT = 'INTERCITY_TRANSPORT' as const;
export type SummaryCategory = BudgetCategory | typeof INTERCITY_TRANSPORT;
export const SUMMARY_CATEGORIES: readonly SummaryCategory[] = [
  ...Object.values(BudgetCategory),
  INTERCITY_TRANSPORT,
];

/** One amount that counts toward the itinerary budget, in its own currency. */
export interface BudgetItem {
  dayId: string;
  category: SummaryCategory;
  amountMinor: number;
  currency: string;
}

/** Sum of the items sharing a day, category and currency: converted as one amount. */
export type BudgetGroup = BudgetItem;

/**
 * Adds up items per (day, category, currency) before any conversion, so each amount is
 * converted once per group and rounding happens as few times as possible (ITN-18).
 */
export function groupBudgetItems(items: readonly BudgetItem[]): BudgetGroup[] {
  const groups = new Map<string, BudgetGroup>();
  for (const item of items) {
    const key = `${item.dayId}|${item.category}|${item.currency}`;
    const group = groups.get(key);
    if (group) group.amountMinor += item.amountMinor;
    else groups.set(key, { ...item });
  }
  return [...groups.values()];
}

/** An empty total per summary category. */
export function emptyByCategory(): Record<SummaryCategory, number> {
  return Object.fromEntries(SUMMARY_CATEGORIES.map((c) => [c, 0])) as Record<
    SummaryCategory,
    number
  >;
}

/** The fields an edit may send (the update DTOs satisfy these; kept structural so the DTOs can import this file). */
interface EntryEdit {
  category?: string;
  amountMinor?: number;
  currency?: string;
  note?: string;
}
interface TransportEdit {
  dayId?: string;
  mode?: string;
  fromCityId?: string;
  toCityId?: string;
  amountMinor?: number;
  currency?: string;
}

/**
 * ITN-14: the `$set` of a budget-entry edit, built field by field from validated values (never the raw
 * body), so no query operator can reach the update.
 */
export function entryUpdateSet(dto: EntryEdit): Partial<BudgetEntry> {
  const set: Partial<BudgetEntry> = {};
  if (dto.category !== undefined) {
    set.category = Object.values(BudgetCategory).find(
      (c) => c === dto.category,
    );
  }
  if (dto.amountMinor !== undefined) set.amountMinor = Number(dto.amountMinor);
  if (dto.currency !== undefined) set.currency = String(dto.currency);
  if (dto.note !== undefined) set.note = String(dto.note);
  return set;
}

/** ITN-16: the `$set` of a transport-cost edit, built field by field like {@link entryUpdateSet}. */
export function transportUpdateSet(dto: TransportEdit): Partial<TransportCost> {
  const set: Partial<TransportCost> = {};
  if (dto.dayId !== undefined) set.dayId = new Types.ObjectId(dto.dayId);
  if (dto.mode !== undefined) {
    set.mode = Object.values(TransportMode).find((m) => m === dto.mode);
  }
  if (dto.fromCityId !== undefined) set.fromCityId = String(dto.fromCityId);
  if (dto.toCityId !== undefined) set.toCityId = String(dto.toCityId);
  if (dto.amountMinor !== undefined) set.amountMinor = Number(dto.amountMinor);
  if (dto.currency !== undefined) set.currency = String(dto.currency);
  return set;
}

/**
 * ITN-18: flattens budget entries, activity costs (under ACTIVITIES, in the platform currency when
 * the activity has none) and intercity transport (ITN-16) into one list of amounts to group and convert.
 */
export function summaryItems(
  entries: readonly BudgetEntry[],
  transports: readonly TransportCost[],
  activities: readonly {
    dayId: Types.ObjectId;
    costMinor?: number | null;
    currency?: string | null;
  }[],
  platformCurrency: string,
): BudgetItem[] {
  return [
    ...entries.map((e) => ({
      dayId: e.dayId.toHexString(),
      category: e.category,
      amountMinor: e.amountMinor,
      currency: e.currency,
    })),
    ...activities.map((a) => ({
      dayId: a.dayId.toHexString(),
      category: BudgetCategory.Activities,
      amountMinor: a.costMinor ?? 0,
      currency: a.currency ?? platformCurrency,
    })),
    ...transports.map((t) => ({
      dayId: t.dayId.toHexString(),
      category: INTERCITY_TRANSPORT,
      amountMinor: t.amountMinor,
      currency: t.currency,
    })),
  ];
}
