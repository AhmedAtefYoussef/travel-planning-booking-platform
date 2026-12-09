import { z } from 'zod';
import type { Schemas } from '@/shared/api/types';
import {
  checkAmount,
  fromMinorUnits,
  toMinorUnits,
  type MinorUnitsOf,
} from './entries';

export type TransportCost = Schemas['TransportCostDto'];
export type TransportMode = TransportCost['mode'];
export type CreateTransportBody = Schemas['CreateTransportCostDto'];
export type UpdateTransportBody = Schemas['UpdateTransportCostDto'];

/** ITN-16: how the traveller gets from one city to the next. */
export const TRANSPORT_MODES = [
  'FLIGHT',
  'TRAIN',
  'BUS',
  'CAR',
  'FERRY',
  'OTHER',
] as const satisfies readonly TransportMode[];

export const MODE_LABELS: Record<TransportMode, string> = {
  FLIGHT: 'Flight',
  TRAIN: 'Train',
  BUS: 'Bus',
  CAR: 'Car',
  FERRY: 'Ferry',
  OTHER: 'Other',
};

/** The transport form's checks: two different cities, and an amount in the currency's decimals. */
export function transportFormSchema(minorUnitsOf: MinorUnitsOf) {
  return z
    .object({
      dayId: z.string().min(1, 'Choose a day.'),
      mode: z.enum(TRANSPORT_MODES, { error: 'Choose how you travel.' }),
      fromCityId: z.string().min(1, 'Choose where you leave from.'),
      toCityId: z.string().min(1, 'Choose where you are going.'),
      amount: z.string().trim().min(1, 'Enter an amount.'),
      currency: z.string().min(1, 'Choose a currency.'),
    })
    .superRefine((values, ctx) => {
      if (values.fromCityId && values.fromCityId === values.toCityId) {
        ctx.addIssue({
          code: 'custom',
          path: ['toCityId'],
          message: 'Choose a different city from where you leave.',
        });
      }
      checkAmount(values, ctx, minorUnitsOf);
    });
}

export type TransportFormValues = z.input<
  ReturnType<typeof transportFormSchema>
>;

/** The form's starting values: an empty new trip, or the saved one being edited. */
export function transportFormValues(
  cost: TransportCost | undefined,
  defaults: { dayId: string; currency: string },
  minorUnitsOf: MinorUnitsOf,
): TransportFormValues {
  if (!cost) {
    return {
      ...defaults,
      mode: 'FLIGHT',
      fromCityId: '',
      toCityId: '',
      amount: '',
    };
  }
  return {
    dayId: cost.dayId,
    mode: cost.mode,
    fromCityId: cost.fromCityId,
    toCityId: cost.toCityId,
    amount: fromMinorUnits(cost.amountMinor, minorUnitsOf(cost.currency)),
    currency: cost.currency,
  };
}

function amountMinorOf(
  values: TransportFormValues,
  minorUnitsOf: MinorUnitsOf,
): number {
  return toMinorUnits(values.amount, minorUnitsOf(values.currency)) ?? 0;
}

export function toCreateTransportBody(
  values: TransportFormValues,
  minorUnitsOf: MinorUnitsOf,
): CreateTransportBody {
  return {
    dayId: values.dayId,
    mode: values.mode,
    fromCityId: values.fromCityId,
    toCityId: values.toCityId,
    amountMinor: amountMinorOf(values, minorUnitsOf),
    currency: values.currency,
  };
}

/** Only the fields that changed, or null when nothing did. Unlike an entry, the day can change. */
export function toUpdateTransportBody(
  values: TransportFormValues,
  cost: TransportCost,
  minorUnitsOf: MinorUnitsOf,
): UpdateTransportBody | null {
  const body: UpdateTransportBody = {};
  const amountMinor = amountMinorOf(values, minorUnitsOf);
  if (values.dayId !== cost.dayId) body.dayId = values.dayId;
  if (values.mode !== cost.mode) body.mode = values.mode;
  if (values.fromCityId !== cost.fromCityId)
    body.fromCityId = values.fromCityId;
  if (values.toCityId !== cost.toCityId) body.toCityId = values.toCityId;
  if (amountMinor !== cost.amountMinor || values.currency !== cost.currency) {
    body.amountMinor = amountMinor;
  }
  if (values.currency !== cost.currency) body.currency = values.currency;
  return Object.keys(body).length > 0 ? body : null;
}

/** A city for the pickers, grouped by country. */
export type CityGroup = {
  country: string;
  cities: readonly { cityId: string; name: string }[];
};
