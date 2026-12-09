'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { formErrorFor } from '@/shared/forms/use-save';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import {
  citiesByCountry,
  DAY_FORM_FIELDS,
  dayFormSchema,
  NOTES_MAX,
  type City,
  type DayFormValues,
} from '../model/day-plan';

type DayFormProps = {
  cities: readonly City[];
  /** Why the city list is missing, if it failed to load; the form then offers "Try again". */
  citiesError?: string | null;
  /** Reloads the page's data (and with it the city list). */
  onRetryCities?: () => void;
  /** The itinerary's countries, in order: the picker lists their cities. */
  countryCodes: readonly string[];
  countryNames: Readonly<Record<string, string>>;
  defaultValues: DayFormValues;
  /** Shown when the day's current city is no longer in the itinerary's countries. */
  currentCity?: { cityId: string; name: string };
  submitLabel: string;
  onSubmit: (values: DayFormValues) => Promise<void>;
  onCancel: () => void;
};

/**
 * ITN-05 / ITN-09: a day's city (required, from the predefined city list of the itinerary's
 * countries) and its notes. The API checks both again (GEN-13); its fieldErrors land here (GEN-02).
 */
export function DayForm({
  cities,
  citiesError = null,
  onRetryCities,
  countryCodes,
  countryNames,
  defaultValues,
  currentCity,
  submitLabel,
  onSubmit,
  onCancel,
}: DayFormProps) {
  const [rootError, setRootError] = useState<string | null>(null);
  const form = useForm<DayFormValues>({
    resolver: zodResolver(dayFormSchema),
    defaultValues,
  });
  const {
    control,
    register,
    formState: { errors, isSubmitting },
  } = form;
  const groups = citiesByCountry(cities, countryCodes);
  const listed = new Set(cities.map((c) => c.cityId));

  const submit = form.handleSubmit(async (values) => {
    setRootError(null);
    try {
      await onSubmit(values);
    } catch (e) {
      setRootError(
        formErrorFor(e, applyApiErrors(e, form.setError, DAY_FORM_FIELDS)),
      );
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <FormAlert message={rootError} />
      {citiesError ? (
        <div className="grid justify-items-start gap-2">
          <FormAlert message={citiesError} className="w-full" />
          {onRetryCities ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetryCities}
            >
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}

      <FormField
        label="City"
        required
        hint="Hotels and flights for this day are searched in this city."
        error={errors.cityId?.message}
      >
        {(c) => (
          <Controller
            control={control}
            name="cityId"
            render={({ field }) => (
              <Select
                value={field.value || undefined}
                onValueChange={field.onChange}
                disabled={groups.length === 0 && !currentCity}
              >
                <SelectTrigger
                  id={c.id}
                  aria-invalid={c['aria-invalid']}
                  aria-describedby={c['aria-describedby']}
                  onBlur={field.onBlur}
                  className="w-full"
                >
                  <SelectValue
                    placeholder={
                      citiesError
                        ? 'Cities could not be loaded'
                        : groups.length === 0
                          ? 'No cities available for these countries'
                          : 'Choose a city'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {currentCity && !listed.has(currentCity.cityId) ? (
                    <SelectGroup>
                      <SelectLabel>Current city</SelectLabel>
                      <SelectItem value={currentCity.cityId}>
                        {currentCity.name}
                      </SelectItem>
                    </SelectGroup>
                  ) : null}
                  {groups.map((g) => (
                    <SelectGroup key={g.countryCode}>
                      <SelectLabel>
                        {countryNames[g.countryCode] ?? g.countryCode}
                      </SelectLabel>
                      {g.cities.map((city) => (
                        <SelectItem key={city.cityId} value={city.cityId}>
                          {city.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        )}
      </FormField>

      <FormField
        label="Notes"
        hint={`Optional, up to ${NOTES_MAX} characters.`}
        error={errors.notes?.message}
      >
        {(c) => (
          <Textarea
            {...c}
            {...register('notes')}
            rows={3}
            maxLength={NOTES_MAX}
            placeholder="Arrive in the afternoon, dinner by the Nile"
          />
        )}
      </FormField>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          // Without the city list a new day has no city to choose; an existing day keeps its own.
          disabled={isSubmitting || (citiesError !== null && !currentCity)}
        >
          {isSubmitting ? <Spinner label="Saving" /> : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
