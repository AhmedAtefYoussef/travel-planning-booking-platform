'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { isApiError } from '@/shared/api/errors';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import {
  EMPTY_REVIEW_VALUES,
  counterText,
  reviewErrorMessage,
  reviewFormSchema,
  toUpdateBody,
  type ReviewFormValues,
} from '../model/review';
import { StarRatingInput } from './star-rating-input';

/**
 * Create or edit a hotel review (HTL-23, GEN-02): rating 1-5 and optional text with a live counter.
 * `onSubmit` rejects with the ApiError of the request; its fieldErrors land next to the inputs and
 * anything else is shown above the buttons.
 */
export function ReviewForm({
  initial,
  onSubmit,
  onCancel,
}: {
  /** Present when editing: the saved review. */
  initial?: ReviewFormValues;
  onSubmit: (values: ReviewFormValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const ratingLabelId = useId();
  const ratingErrorId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: initial ?? EMPTY_REVIEW_VALUES,
  });
  const { control, formState, setError } = form;
  // GEN-14: reloading or closing the tab with an unsent review asks first.
  useUnsavedChanges(formState.isDirty && !formState.isSubmitting);
  const length = useWatch({ control, name: 'text' }).length;

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (initial && toUpdateBody(values, initial) === null) {
      setFormError('Change the rating or the text before saving.');
      return;
    }
    try {
      await onSubmit(values);
    } catch (e) {
      const root = applyApiErrors(e, setError, ['rating', 'text']);
      if (root !== null) {
        setFormError(
          isApiError(e)
            ? reviewErrorMessage(e.status, e.code, e.message)
            : root,
        );
      }
    }
  });

  const ratingError = formState.errors.rating?.message;

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-1.5">
        <span id={ratingLabelId} className="text-sm font-medium">
          Your rating
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
          <span className="sr-only">(required)</span>
        </span>
        <Controller
          control={control}
          name="rating"
          render={({ field }) => (
            <StarRatingInput
              value={field.value}
              onChange={field.onChange}
              labelId={ratingLabelId}
              describedBy={ratingError ? ratingErrorId : undefined}
              invalid={Boolean(ratingError)}
            />
          )}
        />
        {ratingError ? (
          <p
            id={ratingErrorId}
            role="alert"
            className="text-sm text-destructive"
          >
            {ratingError}
          </p>
        ) : null}
      </div>

      <FormField
        label="Your review (optional)"
        hint={counterText(length)}
        error={formState.errors.text?.message}
      >
        {(props) => (
          <Textarea
            {...props}
            rows={4}
            placeholder="What did you like? What could be better?"
            {...form.register('text')}
          />
        )}
      </FormField>

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Spinner label="Saving" /> : null}
          {initial ? 'Save changes' : 'Submit review'}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={formState.isSubmitting}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
