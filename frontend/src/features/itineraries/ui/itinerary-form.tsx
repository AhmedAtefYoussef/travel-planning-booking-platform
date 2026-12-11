'use client';

import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { DiscardChangesLink } from '@/shared/forms/discard-changes-link';
import { formErrorFor } from '@/shared/forms/use-save';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { FormAlert } from '@/shared/ui/form-alert';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Spinner } from '@/shared/ui/spinner';
import {
  ITINERARY_FORM_FIELDS,
  itineraryFormSchema,
  TITLE_MAX,
  type ItineraryFormValues,
} from '../model/itinerary-form';

export type CountryOption = { code: string; name: string };

type ItineraryFormProps = {
  countries: readonly CountryOption[];
  defaultValues: ItineraryFormValues;
  submitLabel: string;
  /** Saves the values; throw the ApiError so its fieldErrors land next to the inputs (GEN-02). */
  onSubmit: (values: ItineraryFormValues) => Promise<void>;
  onCancel?: () => void;
  /** Cancel as a link that asks before discarding edits (full-page form, GEN-14). */
  cancelHref?: string;
};

/**
 * ITN-01 / ITN-20: title, countries from the predefined list, start date and visibility. Used to
 * create an itinerary and to edit one. The schema gives early feedback; the API is the authority.
 */
export function ItineraryForm({
  countries,
  defaultValues,
  submitLabel,
  onSubmit,
  onCancel,
  cancelHref,
}: ItineraryFormProps) {
  // Unique per form: the create page can stay mounted (hidden) while the edit dialog is open.
  const uid = useId();
  const errorId = `${uid}-countries-error`;
  const visibilityErrorId = `${uid}-visibility-error`;
  const [rootError, setRootError] = useState<string | null>(null);
  const form = useForm<ItineraryFormValues>({
    resolver: zodResolver(itineraryFormSchema),
    defaultValues,
  });
  const {
    control,
    register,
    formState: { errors, isSubmitting, isDirty },
  } = form;
  const dirty = isDirty && !isSubmitting;
  useUnsavedChanges(dirty);

  // The API reports a bad code on its item (`countries[0]` -> `countries.0`), the schema on the list.
  const countriesError =
    errors.countries?.message ??
    errors.countries?.root?.message ??
    (Array.isArray(errors.countries)
      ? errors.countries.find((e) => e?.message)?.message
      : undefined);

  const submit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      // GEN-16: errors that belong to no field keep their recovery hint (sign in, retry, refresh).
      setRootError(
        formErrorFor(
          e,
          applyApiErrors(e, form.setError, ITINERARY_FORM_FIELDS),
        ),
      );
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <FormAlert message={rootError} />

      <FormField
        label="Title"
        required
        hint={`Up to ${TITLE_MAX} characters.`}
        error={errors.title?.message}
      >
        {(c) => (
          <Input
            {...c}
            {...register('title')}
            maxLength={TITLE_MAX}
            autoComplete="off"
            placeholder="Ten days in Egypt"
          />
        )}
      </FormField>

      <Controller
        control={control}
        name="countries"
        render={({ field }) => (
          <fieldset
            className="grid gap-2"
            aria-describedby={countriesError ? errorId : undefined}
          >
            <legend className="mb-1 text-sm font-medium">
              Countries{' '}
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
              <span className="sr-only">(required)</span>
            </legend>
            {countries.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                The country list is not available right now. Reload the page to
                try again.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {countries.map((country) => {
                  const id = `${uid}-country-${country.code}`;
                  const checked = field.value.includes(country.code);
                  return (
                    <div key={country.code} className="flex items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={checked}
                        aria-invalid={countriesError ? true : undefined}
                        onCheckedChange={(next) =>
                          field.onChange(
                            next === true
                              ? [...field.value, country.code]
                              : field.value.filter((c) => c !== country.code),
                          )
                        }
                        onBlur={field.onBlur}
                      />
                      <Label htmlFor={id} className="font-normal">
                        {country.name}
                      </Label>
                    </div>
                  );
                })}
              </div>
            )}
            {countriesError ? (
              <p id={errorId} className="text-sm text-destructive">
                {countriesError}
              </p>
            ) : null}
          </fieldset>
        )}
      />

      <FormField
        label="Start date"
        required
        hint="Day 1 of the trip. Every day's date follows from it."
        error={errors.startDate?.message}
        className="max-w-xs"
      >
        {(c) => <Input {...c} {...register('startDate')} type="date" />}
      </FormField>

      <Controller
        control={control}
        name="visibility"
        render={({ field }) => (
          <fieldset
            className="grid gap-2"
            aria-describedby={errors.visibility ? visibilityErrorId : undefined}
          >
            <legend className="mb-1 text-sm font-medium">Visibility</legend>
            {(
              [
                ['PRIVATE', 'Private', 'Only you can see it.'],
                [
                  'PUBLIC',
                  'Public',
                  'Anyone can find it in itinerary search and read it; only you can edit it.',
                ],
              ] as const
            ).map(([value, label, hint]) => (
              <label key={value} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name={field.name}
                  value={value}
                  checked={field.value === value}
                  onChange={() => field.onChange(value)}
                  onBlur={field.onBlur}
                  className="mt-0.5 size-4 accent-primary"
                />
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="block text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
            {errors.visibility ? (
              <p id={visibilityErrorId} className="text-sm text-destructive">
                {errors.visibility.message}
              </p>
            ) : null}
          </fieldset>
        )}
      />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {cancelHref ? (
          <DiscardChangesLink href={cancelHref} dirty={dirty} />
        ) : onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Saving" /> : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
