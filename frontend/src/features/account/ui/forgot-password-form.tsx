'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { formErrorFor } from '@/shared/forms/use-save';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { forgotPassword } from '../api/account-api';
import {
  FORGOT_PASSWORD_FIELDS,
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from '../model/schemas';

const linkClass = 'font-medium text-primary underline-offset-4 hover:underline';

/**
 * ACC-07: ask for a password reset link. The API answers the same way for every email, so the page
 * shows its message and never says whether the account exists.
 */
export function ForgotPasswordForm() {
  const [sent, setSent] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      setSent(await forgotPassword(values.email));
    } catch (error) {
      setFormError(
        formErrorFor(
          error,
          applyApiErrors(error, form.setError, FORGOT_PASSWORD_FIELDS),
        ),
      );
    }
  });

  if (sent) {
    return (
      <div className="grid gap-4">
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-sm"
        >
          <MailCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-primary"
          />
          <span>{sent}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          Nothing arrived? Check your spam folder, or{' '}
          <button
            type="button"
            className={linkClass}
            onClick={() => setSent(null)}
          >
            try again
          </button>
          .
        </p>
        <p className="text-center text-sm">
          <Link className={linkClass} href={ROUTES.login}>
            Back to log in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4">
      <FormAlert message={formError} />
      <FormField label="Email" required error={errors.email?.message}>
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            autoComplete="email"
            inputMode="email"
          />
        )}
      </FormField>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Spinner label="Sending" /> : null}
        Send reset link
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Remembered it?{' '}
        <Link className={linkClass} href={ROUTES.login}>
          Log in
        </Link>
      </p>
    </form>
  );
}
