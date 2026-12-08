import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';
import { formatCalendarDate } from '@/shared/lib/format';

export type BudgetEntry = Schemas['BudgetEntryDto'];
export type EntryCategory = BudgetEntry['category'];
export type CreateEntryBody = Schemas['CreateBudgetEntryDto'];
export type UpdateEntryBody = Schemas['UpdateBudgetEntryDto'];

/** The categories a budget entry can have (ITN-14); intercity transport has its own form (ITN-16). */
export const ENTRY_CATEGORIES = [
  'FOOD',
  'ACCOMMODATION',
  'IN_CITY_TRANSPORT',
  'ACTIVITIES',
] as const satisfies readonly EntryCategory[];

/** Same limits as the API, which stays the authority (GEN-13). */
export const MAX_AMOUNT_MINOR = 1_000_000_000_000;
export const NOTE_MAX = 200;

/** Digits after the decimal point for a currency code (0 for JPY). */
export type MinorUnitsOf = (currency: string) => number;

/**
 * What the user typed ("25.50") as a whole number of minor units (2550), or null when it is not a
 * non-negative number with at most `minorUnits` decimals.
 */
export function toMinorUnits(
  amount: string,
  minorUnits: number,
): number | null {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(amount.trim());
  if (!match) return null;
  const fraction = match[2] ?? '';
  if (fraction.length > minorUnits) return null;
  const value = Number(match[1] + fraction.padEnd(minorUnits, '0'));
  return Number.isSafeInteger(value) ? value : null;
}

/** A stored amount (2550) as the text the form shows for editing ("25.50"). */
export function fromMinorUnits(
  amountMinor: number,
  minorUnits: number,
): string {
  if (minorUnits === 0) return String(amountMinor);
  const digits = String(amountMinor).padStart(minorUnits + 1, '0');
  return `${digits.slice(0, -minorUnits)}.${digits.slice(-minorUnits)}`;
}

function amountHint(minorUnits: number): string {
  return minorUnits === 0
    ? 'Enter a whole amount of 0 or more.'
    : `Enter an amount of 0 or more with up to ${minorUnits} decimals.`;
}

/**
 * Adds an issue on `amount` when it is not a valid amount in the chosen currency's decimals or is
 * above the API limit. Shared by the entry and transport cost forms.
 */
export function checkAmount(
  values: { amount: string; currency: string },
  ctx: z.RefinementCtx,
  minorUnitsOf: MinorUnitsOf,
): void {
  if (!values.amount) return;
  const units = minorUnitsOf(values.currency);
  const minor = toMinorUnits(values.amount, units);
  if (minor === null) {
    ctx.addIssue({
      code: 'custom',
      path: ['amount'],
      message: amountHint(units),
    });
  } else if (minor > MAX_AMOUNT_MINOR) {
    ctx.addIssue({
      code: 'custom',
      path: ['amount'],
      message: 'That amount is too large.',
    });
  }
}

/** The entry form's checks; the amount's decimals depend on the chosen currency. */
export function entryFormSchema(minorUnitsOf: MinorUnitsOf) {
  return z
    .object({
      dayId: z.string().min(1, 'Choose a day.'),
      category: z.enum(ENTRY_CATEGORIES, { error: 'Choose a category.' }),
      amount: z.string().trim().min(1, 'Enter an amount.'),
      currency: z.string().min(1, 'Choose a currency.'),
      note: z
        .string()
        .trim()
        .max(NOTE_MAX, `Keep the note to ${NOTE_MAX} characters or fewer.`),
    })
    .superRefine((values, ctx) => checkAmount(values, ctx, minorUnitsOf));
}

export type EntryFormValues = z.input<ReturnType<typeof entryFormSchema>>;

/** The form's starting values: an empty new entry, or the saved one being edited. */
export function entryFormValues(
  entry: BudgetEntry | undefined,
  defaults: { dayId: string; currency: string },
  minorUnitsOf: MinorUnitsOf,
): EntryFormValues {
  if (!entry) {
    return { ...defaults, category: 'FOOD', amount: '', note: '' };
  }
  return {
    dayId: entry.dayId,
    category: entry.category,
    amount: fromMinorUnits(entry.amountMinor, minorUnitsOf(entry.currency)),
    currency: entry.currency,
    note: entry.note,
  };
}

function amountMinorOf(
  values: EntryFormValues,
  minorUnitsOf: MinorUnitsOf,
): number {
  return toMinorUnits(values.amount, minorUnitsOf(values.currency)) ?? 0;
}

export function toCreateBody(
  values: EntryFormValues,
  minorUnitsOf: MinorUnitsOf,
): CreateEntryBody {
  const note = values.note.trim();
  return {
    category: values.category,
    amountMinor: amountMinorOf(values, minorUnitsOf),
    currency: values.currency,
    ...(note ? { note } : {}),
  };
}

/** Only the fields that changed, or null when nothing did. The day of an entry cannot change. */
export function toUpdateBody(
  values: EntryFormValues,
  entry: BudgetEntry,
  minorUnitsOf: MinorUnitsOf,
): UpdateEntryBody | null {
  const body: UpdateEntryBody = {};
  const amountMinor = amountMinorOf(values, minorUnitsOf);
  const note = values.note.trim();
  if (values.category !== entry.category) body.category = values.category;
  if (amountMinor !== entry.amountMinor || values.currency !== entry.currency) {
    body.amountMinor = amountMinor;
  }
  if (values.currency !== entry.currency) body.currency = values.currency;
  if (note !== entry.note) body.note = note;
  return Object.keys(body).length > 0 ? body : null;
}

export type DayOption = { id: string; label: string };

/** "Day 2 · Wed, Dec 9, 2026 · Cairo": how each itinerary day is named in the form and the list. */
export function dayOptions(
  days: readonly {
    id: string;
    dayNumber: number;
    date: string;
    cityName: string | null;
  }[],
): DayOption[] {
  return days.map((day) => ({
    id: day.id,
    label: [`Day ${day.dayNumber}`, formatCalendarDate(day.date), day.cityName]
      .filter(Boolean)
      .join(' · '),
  }));
}
