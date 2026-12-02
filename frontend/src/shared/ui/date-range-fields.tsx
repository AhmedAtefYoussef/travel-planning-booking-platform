'use client';

import { addDays, isIsoDate, type StayErrors } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';

/** Same keys as validateStay() and the API, so their errors pass straight through. */
export type DateRangeValue = { checkIn: string; checkOut: string };

type DateRangeFieldsProps = {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  /** Field errors, from validateStay() or from the API's fieldErrors, as they are. */
  errors?: StayErrors;
  /** Earliest allowed start (today at the provider); omit to allow past dates. */
  minStart?: string;
  /** Longest range in nights; caps the end picker. */
  maxNights?: number;
  startLabel?: string;
  endLabel?: string;
  startName?: string;
  endName?: string;
  required?: boolean;
  className?: string;
};

/**
 * Two native date inputs whose limits follow each other (GEN-16: prevent common input errors):
 * the end can never be picked on or before the start, nor beyond `maxNights`, and the start never
 * before `minStart`. Moving the start past the end clears the end instead of keeping a bad range.
 * Typed values are still validated by the caller and by the API (GEN-13).
 */
export function DateRangeFields({
  value,
  onChange,
  errors = {},
  minStart,
  maxNights,
  startLabel = 'Check-in',
  endLabel = 'Check-out',
  startName = 'checkIn',
  endName = 'checkOut',
  required = true,
  className,
}: DateRangeFieldsProps) {
  const { checkIn, checkOut } = value;
  const startOk = isIsoDate(checkIn);
  const endMin = startOk ? addDays(checkIn, 1) : minStart;
  const endMax = startOk && maxNights ? addDays(checkIn, maxNights) : undefined;

  function changeStart(start: string) {
    const keepEnd =
      !checkOut ||
      !isIsoDate(start) ||
      (checkOut > start &&
        (!maxNights || checkOut <= addDays(start, maxNights)));
    onChange({ checkIn: start, checkOut: keepEnd ? checkOut : '' });
  }

  return (
    <div className={cn('grid gap-4 sm:grid-cols-2', className)}>
      <FormField label={startLabel} error={errors.checkIn} required={required}>
        {(control) => (
          <Input
            {...control}
            type="date"
            name={startName}
            min={minStart}
            value={checkIn}
            onChange={(event) => changeStart(event.target.value)}
          />
        )}
      </FormField>
      <FormField label={endLabel} error={errors.checkOut} required={required}>
        {(control) => (
          <Input
            {...control}
            type="date"
            name={endName}
            min={endMin}
            max={endMax}
            value={checkOut}
            onChange={(event) =>
              onChange({ checkIn, checkOut: event.target.value })
            }
          />
        )}
      </FormField>
    </div>
  );
}
