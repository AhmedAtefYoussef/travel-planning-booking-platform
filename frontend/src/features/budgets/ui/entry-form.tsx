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
import { createEntry, updateEntry } from '../api/entries-api';
import { CATEGORY_LABELS } from '../model/categories';
import {
  ENTRY_CATEGORIES,
  NOTE_MAX,
  entryFormSchema,
  entryFormValues,
  toCreateBody,
  toUpdateBody,
  type BudgetEntry,
  type DayOption,
  type EntryFormValues,
} from '../model/entries';
import { LinkedAmount } from './linked-badge';

type EntryFormProps = {
  itineraryId: string;
  days: readonly DayOption[];
  currencies: readonly Currency[];
  /** Pre-selected day and currency for a new entry. */
  defaults: { dayId: string; currency: string };
  /** Present when editing: the saved entry (its day cannot change). */
  entry?: BudgetEntry;
  /** Called after a successful save (the page data is refreshed by then). */
  onDone?: () => void;
  onCancel?: () => void;
};

const FIELDS = ['dayId', 'category', 'amount', 'currency', 'note'] as const;

/** The look of the kit's inputs, for the native selects in the budget forms. */
export const selectClass =
  'h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive';

/**
 * Adds or edits one budget entry (ITN-14, GEN-02): day, category, amount in the chosen currency's
 * own decimals, and an optional note. The API's field errors land on the matching inputs (its
 * `amountMinor` on the amount); anything else is shown above the buttons.
 */
export function EntryForm({
  itineraryId,
  days,
  currencies,
  defaults,
  entry,
  onDone,
  onCancel,
}: EntryFormProps) {
  const minorUnitsOf = useMemo(() => {
    const units = new Map(currencies.map((c) => [c.code, c.minorUnits]));
    return (code: string) => units.get(code) ?? 2;
  }, [currencies]);
  const form = useForm<EntryFormValues>({
    resolver: zodResolver(entryFormSchema(minorUnitsOf)),
    defaultValues: entryFormValues(entry, defaults, minorUnitsOf),
  });
  const { formState, register, reset, setError } = form;
  const [unchanged, setUnchanged] = useState(false);

  // The API names the amount `amountMinor`; the form edits it as `amount`.
  const setApiError: UseFormSetError<EntryFormValues> = (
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
    if (entry) {
      const body = toUpdateBody(values, entry, minorUnitsOf);
      if (!body) {
        setUnchanged(true);
        return;
      }
      const saved = await save(
        () => updateEntry(entry.id, body),
        'Entry updated.',
      );
      if (saved) onDone?.();
      return;
    }
    const saved = await save(
      () =>
        createEntry(
          itineraryId,
          values.dayId,
          toCreateBody(values, minorUnitsOf),
        ),
      'Entry added.',
    );
    if (saved) {
      reset({ ...values, amount: '', note: '' });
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

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      {entry ? (
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Day</span>
          <p className="flex h-9 items-center text-sm text-muted-foreground">
            {days.find((day) => day.id === entry.dayId)?.label ?? 'Unknown day'}
          </p>
        </div>
      ) : (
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
      )}
      <FormField label="Category" required error={errors.category?.message}>
        {(control) => (
          <select
            {...control}
            {...register('category')}
            className={selectClass}
          >
            {ENTRY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        )}
      </FormField>
      {entry?.bookingId ? (
        <LinkedAmount amount={formatMoney(entry.amountMinor, entry.currency)} />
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
      <FormField
        label="Note (optional)"
        hint={`Up to ${NOTE_MAX} characters.`}
        error={errors.note?.message}
        className="sm:col-span-2"
      >
        {(control) => (
          <Input {...control} {...register('note')} maxLength={NOTE_MAX} />
        )}
      </FormField>

      {alert ? (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {alert}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Saving" /> : null}
          {entry ? 'Save changes' : 'Add entry'}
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
