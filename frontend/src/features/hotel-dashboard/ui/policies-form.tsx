'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useSave } from '@/shared/forms/use-save';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { zoneSuffix } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { setHotelPolicies } from '../api/mutations';
import {
  MAX_TIERS,
  policiesSchema,
  refundFor,
  type PoliciesInput,
  type PoliciesValues,
} from '../model/forms';

type Tier = { daysBefore: number; refundPercent: number };

type PoliciesFormProps = {
  hotelId: string;
  /** The hotel's IANA time zone (GEN-06), named in the time hint when known. */
  timeZone?: string | null;
  current: {
    checkInTime: string | null;
    checkOutTime: string | null;
    cancellationTiers: readonly Tier[];
  };
};

/**
 * HTL-09 check-in/check-out times and HTL-10 cancellation tiers, saved together (the API replaces
 * the whole policy). A live preview shows the refund for a cancellation N days before check-in.
 * Reservations already made keep the policy they accepted.
 */
export function PoliciesForm({
  hotelId,
  current,
  timeZone = null,
}: PoliciesFormProps) {
  const form = useForm<PoliciesInput, unknown, PoliciesValues>({
    defaultValues: {
      // Unset times start empty: prefilled defaults would look saved while the hotel page shows none.
      checkInTime: current.checkInTime ?? '',
      checkOutTime: current.checkOutTime ?? '',
      cancellationTiers: [...current.cancellationTiers]
        .sort((a, b) => b.daysBefore - a.daysBefore)
        .map((t) => ({
          daysBefore: String(t.daysBefore),
          refundPercent: String(t.refundPercent),
        })),
    },
    resolver: zodResolver(policiesSchema),
  });
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState,
    reset,
    getValues,
  } = form;
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'cancellationTiers',
  });
  const { save, formError } = useSave(setError, [
    'checkInTime',
    'checkOutTime',
    'cancellationTiers',
  ]);
  const watched = useWatch({ control });
  const [days, setDays] = useState('10');
  const errors = formState.errors;
  useUnsavedChanges(formState.isDirty && !formState.isSubmitting);

  const preview = (() => {
    const parsed = policiesSchema.safeParse(watched);
    if (!parsed.success || !/^\d{1,4}$/.test(days)) return null;
    return refundFor(parsed.data.cancellationTiers, Number(days));
  })();

  const onSubmit = handleSubmit(async (values) => {
    const ok = await save(
      () =>
        setHotelPolicies(hotelId, {
          checkInTime: values.checkInTime,
          checkOutTime: values.checkOutTime,
          cancellationTiers: values.cancellationTiers,
        }),
      'Policies saved',
    );
    if (ok) reset(getValues());
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6">
      <FormAlert message={formError} />
      <div className="grid gap-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Check-in from"
            required
            hint={`The hotel's local time${zoneSuffix(timeZone)}.`}
            error={errors.checkInTime?.message}
          >
            {(props) => (
              <Input type="time" {...props} {...register('checkInTime')} />
            )}
          </FormField>
          <FormField
            label="Check-out by"
            required
            hint="May be earlier than check-in."
            error={errors.checkOutTime?.message}
          >
            {(props) => (
              <Input type="time" {...props} {...register('checkOutTime')} />
            )}
          </FormField>
        </div>

        <div className="grid gap-3">
          <h3 className="font-medium">Cancellation refunds</h3>
          {fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tiers: cancelled reservations are never refunded. Add a tier to
              offer refunds.
            </p>
          ) : (
            <ul className="grid gap-3">
              {fields.map((field, i) => (
                <li
                  key={field.id}
                  className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]"
                >
                  <FormField
                    label={`Tier ${i + 1}: days before check-in, at least`}
                    required
                    error={errors.cancellationTiers?.[i]?.daysBefore?.message}
                  >
                    {(props) => (
                      <Input
                        inputMode="numeric"
                        {...props}
                        {...register(`cancellationTiers.${i}.daysBefore`)}
                      />
                    )}
                  </FormField>
                  <FormField
                    label={`Tier ${i + 1}: refund (%)`}
                    required
                    error={
                      errors.cancellationTiers?.[i]?.refundPercent?.message
                    }
                  >
                    {(props) => (
                      <Input
                        inputMode="decimal"
                        {...props}
                        {...register(`cancellationTiers.${i}.refundPercent`)}
                      />
                    )}
                  </FormField>
                  <Button
                    type="button"
                    variant="ghost"
                    className="sm:mt-6"
                    onClick={() => remove(i)}
                  >
                    <Trash2 aria-hidden="true" />
                    <span className="sr-only">Remove tier {i + 1}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {errors.cancellationTiers?.message ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.cancellationTiers.message}
            </p>
          ) : null}
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={fields.length >= MAX_TIERS}
              onClick={() => append({ daysBefore: '', refundPercent: '' })}
            >
              <Plus aria-hidden="true" />
              Add tier
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-3 rounded-lg bg-muted p-3 text-sm">
            <label className="grid gap-1">
              <span>Preview: cancelling this many days before check-in</span>
              <Input
                inputMode="numeric"
                className="w-24 bg-background"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>
            <p aria-live="polite" className="pb-2 font-medium">
              {preview === null
                ? 'Fix the tiers above to see the refund.'
                : `refunds ${preview}% of the reservation total.`}
            </p>
          </div>
        </div>

        <div>
          <Button
            type="submit"
            disabled={formState.isSubmitting || !formState.isDirty}
          >
            {formState.isSubmitting ? <Spinner /> : null}
            Save policies
          </Button>
        </div>
      </div>
    </form>
  );
}
