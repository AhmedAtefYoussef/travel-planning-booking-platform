import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { isApiError } from '@/shared/api/errors';
import { publicEnv } from '@/shared/config/env';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { formatMoney } from '@/shared/lib/format';
import { holdFlight } from '../api/checkout-api';
import type { FlightLeg } from '../api/flight-legs.server';
import { payPath } from '../model/kinds';
import {
  baggageLimits,
  passengerFormSchema,
  passengerSlots,
  toBookingBody,
  type FlightSelection,
  type LegInfo,
} from '../model/passengers';
import { useFlightQuote } from './use-flight-quote';

/** API codes that mean the seats cannot be held at all: the user must search again. */
const HOLD_BLOCKERS = new Set([
  'INSUFFICIENT_INVENTORY',
  'PROVIDER_INACTIVE',
  'CONFLICT',
  'NOT_FOUND',
]);
const FALLBACK_CURRENCY = publicEnv.NEXT_PUBLIC_PLATFORM_CURRENCY;

type Schema = ReturnType<typeof passengerFormSchema>;
type FormIn = z.input<Schema>;
type FormOut = z.output<Schema>;
export type PassengerForm = UseFormReturn<FormIn, unknown, FormOut>;

const EMPTY_PASSENGER = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  documentNumber: '',
  extraBags: '',
  extraBagsWeightKg: '',
};

/** The user's local calendar day, which the schema uses to reject dates of birth in the future. */
function todayLocalYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * State of the flight passenger-details step (FLT-19): the form and its validation, the live price
 * (FLT-21, via `useFlightQuote`) and the seat hold on submit (FLT-22). On success the user moves on
 * to payment; when the seats are gone the form shows why and offers a way back to the search.
 */
export function useFlightDetailsForm(
  selection: FlightSelection,
  legs: FlightLeg[],
) {
  const router = useRouter();
  const slots = useMemo(() => passengerSlots(selection.counts), [selection]);
  const legsInfo = useMemo<LegInfo[]>(
    () =>
      legs.map((l) => ({
        departureLocalDate: l.departureLocalDate,
        maxKgPerBag: l.maxKgPerBag,
        maxExtraBagsPerPassenger:
          l.extraBaggage?.maxExtraBagsPerPassenger ?? null,
      })),
    [legs],
  );
  const schema = useMemo(
    () => passengerFormSchema(legsInfo, todayLocalYmd),
    [legsInfo],
  );
  // Passenger types (adult, child, infant) are decided by their age on the first departure date.
  const firstDate = legs[0].departureLocalDate;

  const form = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { passengers: slots.map(() => ({ ...EMPTY_PASSENGER })) },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  // GEN-14: closing or reloading the tab with typed passenger details asks first.
  useUnsavedChanges(isDirty && !isSubmitting);
  const values = useWatch({ control: form.control });

  const quote = useFlightQuote({
    schema,
    values,
    selection,
    firstDate,
    setError: form.setError,
  });

  const [rootError, setRootError] = useState<string | null>(null);
  const [soldOut, setSoldOut] = useState(false);

  const onSubmit = form.handleSubmit(async (data) => {
    setRootError(null);
    setSoldOut(false);
    try {
      const booking = await holdFlight(
        toBookingBody(selection, data, firstDate),
      );
      router.replace(payPath('flight', booking.id) as Route);
    } catch (e) {
      if (isApiError(e) && HOLD_BLOCKERS.has(e.code)) {
        toast.error(e.message);
        setRootError(e.message);
        setSoldOut(true);
        return;
      }
      setRootError(applyApiErrors(e, form.setError, ['passengers']));
    }
  });

  const currency = quote.currency ?? FALLBACK_CURRENCY;
  const seats = selection.counts.ADULT + selection.counts.CHILD;
  // Before the details are complete, show the base fares only (infants and bags are added later).
  const estimate = legs.reduce((sum, l) => sum + l.fareMinor * seats, 0);

  return {
    form,
    slots,
    firstDate,
    onSubmit,
    quote,
    rootError,
    soldOut,
    isSubmitting,
    dirty: isDirty && !isSubmitting,
    listError: errors.passengers?.root?.message ?? errors.passengers?.message,
    ...baggageLimits(legsInfo),
    bagPrice: formatMoney(
      legs[0].extraBaggage?.pricePerBagMinor ?? 0,
      currency,
    ),
    estimate: formatMoney(estimate, currency),
  };
}
