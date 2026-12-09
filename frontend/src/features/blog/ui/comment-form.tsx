'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { describeApiError } from '@/shared/api/describe-error';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { Button } from '@/shared/ui/button';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { Textarea } from '@/shared/ui/textarea';
import {
  COMMENT_MAX,
  commentSchema,
  counterText,
  type CommentValues,
} from '../model/interactions';

/**
 * Writes or edits a comment (BLG-05, BLG-07, GEN-02): 1-500 characters with a live counter. A new
 * comment's box is cleared after posting. `onSubmit` rejects with the request's error; its
 * fieldErrors land on the text box and anything else is shown above the buttons.
 */
export function CommentForm({
  initial = '',
  label,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  label: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CommentValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: initial },
  });
  const { control, formState, register, reset, setError } = form;
  const length = useWatch({ control, name: 'body' }).length;

  const submit = form.handleSubmit(async ({ body }) => {
    setFormError(null);
    try {
      await onSubmit(body.trim());
      if (!onCancel) reset({ body: '' });
    } catch (error) {
      const unplaced = applyApiErrors(error, setError, ['body']);
      if (unplaced !== null) setFormError(describeApiError(error).message);
    }
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <FormField
        label={label}
        hint={counterText(length, COMMENT_MAX)}
        error={formState.errors.body?.message}
      >
        {(props) => (
          <Textarea
            {...props}
            {...register('body')}
            rows={3}
            maxLength={COMMENT_MAX}
          />
        )}
      </FormField>
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Spinner label="Saving" /> : null}
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            size="sm"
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
