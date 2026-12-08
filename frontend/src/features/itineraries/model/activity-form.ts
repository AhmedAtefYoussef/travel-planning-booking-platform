import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';
import type { Activity } from './days';

export type CreateActivityBody = Schemas['CreateActivityDto'];
export type UpdateActivityBody = Schemas['UpdateActivityDto'];
export type Currency = Schemas['CurrencyDto'];

/** ITN-10: the limits the API enforces. */
export const ACTIVITY_NAME_MAX = 100;
export const ACTIVITY_DESCRIPTION_MAX = 2000;

/** A currency's minor units (2 for EUR, 0 for JPY); undefined when it is not a supported currency. */
export type DigitsOf = (currency: string) => number | undefined;

/** Builds a DigitsOf from GET /api/currencies. Never guesses: an unknown code has no decimals. */
export function digitsLookup(currencies: readonly Currency[]): DigitsOf {
  const digits = new Map(currencies.map((c) => [c.code, c.minorUnits]));
  return (code) => digits.get(code);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const AMOUNT = /^\d+(\.\d+)?$/;

/**
 * A major-unit amount typed by the traveller ("12.50") in minor units for `digits` decimals (1250);
 * null when it is not a plain non-negative number or has more decimals than the currency allows.
 */
export function toMinor(amount: string, digits: number): number | null {
  const value = amount.trim();
  if (!AMOUNT.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length > digits) return null;
  const minor = Number(whole + fraction.padEnd(digits, '0'));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Minor units back to the plain amount shown in the form (1250, 2 -> "12.50"; 500, 0 -> "500"). */
export function fromMinor(minor: number, digits: number): string {
  if (digits === 0) return String(minor);
  const text = String(minor).padStart(digits + 1, '0');
  return `${text.slice(0, -digits)}.${text.slice(-digits)}`;
}

/**
 * ITN-10 form rules: name and description required, time and cost optional. The cost needs a
 * currency and a valid amount for that currency's decimals. `digitsOf` gives a currency's minor
 * units (from GET /api/currencies); a currency it does not know is refused rather than assumed to
 * have 2 decimals, which would send 100 times the amount for JPY. The API checks everything again
 * (GEN-13).
 */
export function activityFormSchema(digitsOf: DigitsOf) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(1, 'Enter a name.')
        .max(ACTIVITY_NAME_MAX, `Use at most ${ACTIVITY_NAME_MAX} characters.`),
      description: z
        .string()
        .trim()
        .min(1, 'Enter a description.')
        .max(
          ACTIVITY_DESCRIPTION_MAX,
          `Use at most ${ACTIVITY_DESCRIPTION_MAX} characters.`,
        ),
      time: z
        .string()
        .refine((t) => t === '' || TIME.test(t), 'Use a time such as 09:30.'),
      amount: z.string(),
      currency: z.string(),
    })
    .superRefine((v, ctx) => {
      if (v.amount.trim() === '') return;
      const digits = v.currency ? digitsOf(v.currency) : undefined;
      if (!v.currency)
        ctx.addIssue({
          code: 'custom',
          path: ['currency'],
          message: 'Choose the currency of the cost.',
        });
      else if (digits === undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['currency'],
          message: 'Choose a currency from the list.',
        });
      else if (toMinor(v.amount, digits) === null)
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message:
            digits === 0
              ? `Enter a whole amount in ${v.currency}.`
              : `Enter an amount such as 12.50 (at most ${digits} decimals).`,
        });
    });
}

export type ActivityFormValues = z.infer<ReturnType<typeof activityFormSchema>>;

/** API field -> form field, so the API's fieldErrors land next to the right input (GEN-02). */
export const ACTIVITY_FORM_FIELDS = [
  'name',
  'description',
  'time',
  'amount',
  'currency',
] as const;

/** The API reports cost problems on `costMinor`; the form shows them on the amount input. */
export function toFormField(apiField: string): string {
  return apiField === 'costMinor' ? 'amount' : apiField;
}

export function emptyActivityForm(currency = ''): ActivityFormValues {
  return { name: '', description: '', time: '', amount: '', currency };
}

/**
 * Whether an activity's saved cost can be shown and edited: false when its currency is unknown
 * (the currency list failed to load, or no longer lists it). The form then locks the cost fields
 * and the update leaves the cost as it is.
 */
export function costEditable(activity: Activity, digitsOf: DigitsOf): boolean {
  return (
    activity.currency === null || digitsOf(activity.currency) !== undefined
  );
}

export function activityFormValuesOf(
  activity: Activity,
  digitsOf: DigitsOf,
  fallbackCurrency = '',
): ActivityFormValues {
  const digits =
    activity.currency === null ? undefined : digitsOf(activity.currency);
  return {
    name: activity.name,
    description: activity.description,
    time: activity.time ?? '',
    amount:
      activity.costMinor !== null && digits !== undefined
        ? fromMinor(activity.costMinor, digits)
        : '',
    currency: activity.currency ?? fallbackCurrency,
  };
}

function costOf(
  values: ActivityFormValues,
  digitsOf: DigitsOf,
): { costMinor: number; currency: string } | null {
  if (values.amount.trim() === '') return null;
  const digits = digitsOf(values.currency);
  if (digits === undefined) return null;
  const costMinor = toMinor(values.amount, digits);
  return costMinor === null ? null : { costMinor, currency: values.currency };
}

/** POST .../activities body from valid values: time and cost only when given. */
export function toCreateActivityBody(
  values: ActivityFormValues,
  digitsOf: DigitsOf,
): CreateActivityBody {
  const body: CreateActivityBody = {
    name: values.name.trim(),
    description: values.description.trim(),
  };
  if (values.time) body.time = values.time;
  const cost = costOf(values, digitsOf);
  if (cost) Object.assign(body, cost);
  return body;
}

/**
 * PATCH /api/activities/:id body with only what changed; `null` when nothing did. A cleared time
 * or cost is sent as removeTime / removeCost, which the API cannot combine with a new value. With
 * `costLocked` (see costEditable) the cost is left out entirely, so it is never removed by accident.
 */
export function toUpdateActivityBody(
  values: ActivityFormValues,
  activity: Activity,
  digitsOf: DigitsOf,
  costLocked = false,
): UpdateActivityBody | null {
  const body: UpdateActivityBody = {};
  const name = values.name.trim();
  const description = values.description.trim();
  if (name !== activity.name) body.name = name;
  if (description !== activity.description) body.description = description;

  if (values.time === '' && activity.time !== null) body.removeTime = true;
  else if (values.time !== '' && values.time !== activity.time)
    body.time = values.time;

  const cost = costLocked ? null : costOf(values, digitsOf);
  if (costLocked) {
    // The cost fields were locked: keep the saved cost as it is.
  } else if (!cost && activity.costMinor !== null) body.removeCost = true;
  else if (
    cost &&
    (cost.costMinor !== activity.costMinor ||
      cost.currency !== activity.currency)
  )
    Object.assign(body, cost);

  return Object.keys(body).length > 0 ? body : null;
}
