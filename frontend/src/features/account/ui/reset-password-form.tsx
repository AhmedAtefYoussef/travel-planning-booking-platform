'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { isApiError } from '@/shared/api/errors';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { formErrorFor } from '@/shared/forms/use-save';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { resetPassword } from '../api/account-api';
import {
  PASSWORD_HINT,
  RESET_PASSWORD_FIELDS,
  isResetToken,
  resetPasswordSchema,
  type ResetPasswordValues,
} from '../model/schemas';
import { PasswordInput } from './password-input';

export const INVALID_LINK =
  'This reset link is invalid, already used or expired. Request a new one.';

/**
 * ACC-07: choose a new password from the emailed link (`?token=`). The API signs out every device,
 * so the user logs in again with the new password.
 */
export function ResetPasswordForm() {
  const token = useSearchParams().get('token');
  const [done, setDone] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(
    isResetToken(token) ? null : INVALID_LINK,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    if (!isResetToken(token)) return;
    setFormError(null);
    try {
      await resetPassword(token, values.newPassword);
      setDone(true);
    } catch (error) {
      // A used, expired or replaced link cannot be fixed on this page: offer a new one instead.
      if (isApiError(error) && error.fieldErrors.token) {
        setLinkError(error.fieldErrors.token);
        return;
      }
      setFormError(
        formErrorFor(
          error,
          applyApiErrors(error, form.setError, RESET_PASSWORD_FIELDS),
        ),
      );
    }
  });

  if (done) {
    return (
      <div className="grid gap-4">
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm"
        >
          <CircleCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-primary"
          />
          <span>
            Your password was changed and every device was signed out. Log in
            with the new password.
          </span>
        </p>
        <Button asChild>
          <Link href={ROUTES.login}>Log in</Link>
        </Button>
      </div>
    );
  }

  if (linkError) {
    return (
      <div className="grid gap-4">
        <FormAlert message={linkError} />
        <Button asChild>
          <Link href={ROUTES.forgotPassword}>Request a new link</Link>
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4">
      <FormAlert message={formError} />
      <FormField
        label="New password"
        required
        hint={PASSWORD_HINT}
        error={errors.newPassword?.message}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('newPassword')}
            autoComplete="new-password"
          />
        )}
      </FormField>
      <FormField
        label="Repeat new password"
        required
        error={errors.confirmPassword?.message}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('confirmPassword')}
            autoComplete="new-password"
          />
        )}
      </FormField>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Spinner label="Saving" /> : null}
        Set new password
      </Button>
    </form>
  );
}
