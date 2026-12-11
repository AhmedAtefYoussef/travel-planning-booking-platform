'use client';

import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ApiError, isApiError } from '@/shared/api/errors';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { formErrorFor } from '@/shared/forms/use-save';
import { zoneSuffix } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import {
  ACTIVITY_DESCRIPTION_MAX,
  ACTIVITY_FORM_FIELDS,
  ACTIVITY_NAME_MAX,
  activityFormSchema,
  digitsLookup,
  toFormField,
  type ActivityFormValues,
  type Currency,
} from '../model/activity-form';

type ActivityFormProps = {
  currencies: readonly Currency[];
  /** The day's city and its IANA zone: the time is that city's local time (GEN-06). */
  place?: { cityName: string; timeZone: string | null };
  /**
   * Why the cost cannot be edited (the currency list failed to load, or the saved cost's currency
   * is no longer supported). The cost and currency fields are then disabled and this is shown.
   */
  costLockedReason?: string | null;
  defaultValues: ActivityFormValues;
  submitLabel: string;
  /** Saves the values; throw the ApiError so its fieldErrors land next to the inputs (GEN-02). */
  onSubmit: (values: ActivityFormValues) => Promise<void>;
  onCancel: () => void;
};

/** "Optional. Local time in Cairo (Africa/Cairo).": names whose clock the time follows (GEN-06). */
function timeHint(place: ActivityFormProps['place']): string {
  if (!place) return 'Optional, local time.';
  return `Optional. Local time in ${place.cityName}${zoneSuffix(place.timeZone)}.`;
}

/** The API reports cost problems on `costMinor`; show them on the amount input. */
function withFormFields(e: unknown): unknown {
  if (!isApiError(e) || !e.hasFieldErrors()) return e;
  return new ApiError({
    status: e.status,
    code: e.code,
    message: e.message,
    fieldErrors: Object.fromEntries(
      Object.entries(e.fieldErrors).map(([f, m]) => [toFormField(f), m]),
    ),
  });
}

/**
 * ITN-10: an activity's name, description, optional time and optional cost in a supported currency.
 * The amount is typed in major units and sent in the currency's minor units.
 */
export function ActivityForm({
  currencies,
  place,
  costLockedReason = null,
  defaultValues,
  submitLabel,
  onSubmit,
  onCancel,
}: ActivityFormProps) {
  const [rootError, setRootError] = useState<string | null>(null);
  const costLocked = costLockedReason !== null;
  const schema = useMemo(
    () => activityFormSchema(digitsLookup(currencies)),
    [currencies],
  );
  const form = useForm<ActivityFormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });
  const {
    control,
    register,
    formState: { errors, isSubmitting },
  } = form;

  const submit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      const fieldsError = withFormFields(e);
      setRootError(
        formErrorFor(
          fieldsError,
          applyApiErrors(fieldsError, form.setError, ACTIVITY_FORM_FIELDS),
        ),
      );
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <FormAlert message={rootError} />

      <FormField label="Name" required error={errors.name?.message}>
        {(c) => (
          <Input
            {...c}
            {...register('name')}
            maxLength={ACTIVITY_NAME_MAX}
            autoComplete="off"
            placeholder="Giza Pyramids"
          />
        )}
      </FormField>

      <FormField
        label="Description"
        required
        error={errors.description?.message}
      >
        {(c) => (
          <Textarea
            {...c}
            {...register('description')}
            rows={3}
            maxLength={ACTIVITY_DESCRIPTION_MAX}
            placeholder="Morning visit to the pyramids and the Sphinx"
          />
        )}
      </FormField>

      <FormField
        label="Time"
        hint={timeHint(place)}
        error={errors.time?.message}
        className="max-w-40"
      >
        {(c) => <Input {...c} {...register('time')} type="time" />}
      </FormField>

      <FormAlert message={costLockedReason} />
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <FormField
          label="Cost"
          hint="Optional. Leave empty if it is free or unknown."
          error={errors.amount?.message}
        >
          {(c) => (
            <Input
              {...c}
              {...register('amount')}
              disabled={costLocked}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
            />
          )}
        </FormField>
        <FormField label="Currency" error={errors.currency?.message}>
          {(c) => (
            <Controller
              control={control}
              name="currency"
              render={({ field }) => (
                <Select
                  value={field.value || undefined}
                  onValueChange={field.onChange}
                  disabled={costLocked}
                >
                  <SelectTrigger
                    id={c.id}
                    aria-invalid={c['aria-invalid']}
                    aria-describedby={c['aria-describedby']}
                    onBlur={field.onBlur}
                    className="w-full"
                  >
                    <SelectValue placeholder="Currency" />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((cur) => (
                      <SelectItem key={cur.code} value={cur.code}>
                        {cur.code} · {cur.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </FormField>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Saving" /> : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
