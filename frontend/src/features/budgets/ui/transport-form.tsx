'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm, type UseFormSetError } from 'react-hook-form';
import { useSave } from '@/shared/forms/use-save';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { formatMoney } from '@/shared/lib/format';
import { Spinner } from '@/shared/ui/spinner';
import type { Currency } from '../api/budgets.server';
import { createTransport, updateTransport } from '../api/transport-api';
import type { DayOption } from '../model/entries';
import {
  MODE_LABELS,
  TRANSPORT_MODES,
  toCreateTransportBody,
  toUpdateTransportBody,
  transportFormSchema,
  transportFormValues,
  type CityGroup,
  type TransportCost,
  type TransportFormValues,
} from '../model/transport';
import { selectClass } from './entry-form';
import { LinkedAmount } from './linked-badge';

type TransportFormProps = {
  itineraryId: string;
  days: readonly DayOption[];
  cities: readonly CityGroup[];
  currencies: readonly Currency[];
  /** Pre-selected day and currency for a new trip. */
  defaults: { dayId: string; currency: string };
  /** Present when editing: the saved transport cost. */
  cost?: TransportCost;
  onDone?: () => void;
  onCancel?: () => void;
};

const FIELDS = [
  'dayId',
  'mode',
  'fromCityId',
  'toCityId',
  'amount',
  'currency',
] as const;

/**
 * Adds or edits one intercity transport cost (ITN-16, GEN-02): day, mode, from and to city, and
 * the amount in the chosen currency's decimals. The API's field errors land on the matching inputs
 * (its `amountMinor` on the amount); anything else is shown above the buttons.
 */
export function TransportForm({
  itineraryId,
  days,
  cities,
  currencies,
  defaults,
  cost,
  onDone,
  onCancel,
}: TransportFormProps) {
  const minorUnitsOf = useMemo(() => {
    const units = new Map(currencies.map((c) => [c.code, c.minorUnits]));
    return (code: string) => units.get(code) ?? 2;
  }, [currencies]);
  const form = useForm<TransportFormValues>({
    resolver: zodResolver(transportFormSchema(minorUnitsOf)),
    defaultValues: transportFormValues(cost, defaults, minorUnitsOf),
  });
  const { formState, register, reset, setError } = form;
  const [unchanged, setUnchanged] = useState(false);

  // The API names the amount `amountMinor`; the form edits it as `amount`.
  const setApiError: UseFormSetError<TransportFormValues> = (
    name,
    error,
    options,
  ) =>
    setError(
      (name as string) === 'amountMinor' ? 'amount' : name,
      error,
      options,
    );
  const { save, formError } = useSave(setApiError, [...FIELDS, 'amountMinor']);

  const submit = form.handleSubmit(async (values) => {
    setUnchanged(false);
    if (cost) {
      const body = toUpdateTransportBody(values, cost, minorUnitsOf);
      if (!body) {
        setUnchanged(true);
        return;
      }
      const saved = await save(
        () => updateTransport(cost.id, body),
        'Transport cost updated.',
      );
      if (saved) onDone?.();
      return;
    }
    const saved = await save(
      () =>
        createTransport(
          itineraryId,
          toCreateTransportBody(values, minorUnitsOf),
        ),
      'Transport cost added.',
    );
    if (saved) {
      reset({ ...values, amount: '' });
      onDone?.();
    }
  });

  const options = currencies.some((c) => c.code === defaults.currency)
    ? currencies
    : [
        { code: defaults.currency, name: defaults.currency, minorUnits: 2 },
        ...currencies,
      ];
  const { errors, isSubmitting } = formState;
  const alert = unchanged ? 'Change something before saving.' : formError;

  const cityPicker = (name: 'fromCityId' | 'toCityId', label: string) => (
    <FormField label={label} required error={errors[name]?.message}>
      {(control) => (
        <select {...control} {...register(name)} className={selectClass}>
          <option value="">Choose a city</option>
          {cities.map((group) => (
            <optgroup key={group.country} label={group.country}>
              {group.cities.map((city) => (
                <option key={city.cityId} value={city.cityId}>
                  {city.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}
    </FormField>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <FormField label="Day" required error={errors.dayId?.message}>
        {(control) => (
          <select {...control} {...register('dayId')} className={selectClass}>
            {days.map((day) => (
              <option key={day.id} value={day.id}>
                {day.label}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label="Mode" required error={errors.mode?.message}>
        {(control) => (
          <select {...control} {...register('mode')} className={selectClass}>
            {TRANSPORT_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {MODE_LABELS[mode]}
              </option>
            ))}
          </select>
        )}
      </FormField>
      {cityPicker('fromCityId', 'From')}
      {cityPicker('toCityId', 'To')}
      {cost?.bookingId ? (
        <LinkedAmount amount={formatMoney(cost.amountMinor, cost.currency)} />
      ) : (
        <>
          <FormField label="Amount" required error={errors.amount?.message}>
            {(control) => (
              <Input
                {...control}
                {...register('amount')}
                inputMode="decimal"
                placeholder="0.00"
              />
            )}
          </FormField>
          <FormField label="Currency" required error={errors.currency?.message}>
            {(control) => (
              <select
                {...control}
                {...register('currency')}
                className={selectClass}
              >
                {options.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.code} · {currency.name}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        </>
      )}
      {alert ? (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {alert}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Saving" /> : null}
          {cost ? 'Save changes' : 'Add transport'}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
