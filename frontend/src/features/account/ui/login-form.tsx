'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth, withNext } from '@/features/auth';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Spinner } from '@/shared/ui/spinner';
import { login } from '../api/account-api';
import { loginErrorMessage } from '../model/errors';
import { landingAfterLogin } from '../model/landing';
import { LOGIN_FIELDS, loginSchema, type LoginValues } from '../model/schemas';
import { PasswordInput } from './password-input';

/**
 * ACC-04 / ACC-05 / ACC-10: email and password login. On success the API sets the httpOnly cookies
 * (ACC-19) and the user goes back to the page they wanted (`?next=`) or to their role's home page.
 * A temporary password sends them to change it first (ACC-07a, ACC-13).
 */
export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { state, reload } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  // Someone who is already signed in has nothing to do here: continue to where they were going.
  useEffect(() => {
    if (state.status !== 'authenticated' || leaving) return;
    router.replace(
      landingAfterLogin({
        next,
        role: state.user.role,
        mustChangePassword: state.user.mustChangePassword,
      }) as Route,
    );
  }, [state, next, router, leaving]);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await login(values.email, values.password);
      setLeaving(true);
      await reload();
      router.replace(
        landingAfterLogin({
          next,
          role: result.user.role,
          homePath: result.homePath,
          mustChangePassword: result.user.mustChangePassword,
        }) as Route,
      );
      router.refresh();
    } catch (error) {
      const unplaced = applyApiErrors(error, form.setError, LOGIN_FIELDS);
      setFormError(unplaced === null ? null : loginErrorMessage(error));
      form.resetField('password', { keepError: true });
    }
  });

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
      <FormField label="Password" required error={errors.password?.message}>
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('password')}
            autoComplete="current-password"
          />
        )}
      </FormField>
      <p className="-mt-2 text-right text-sm">
        <Link
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={ROUTES.forgotPassword}
        >
          Forgot your password?
        </Link>
      </p>
      <Button type="submit" disabled={isSubmitting || leaving}>
        {isSubmitting || leaving ? <Spinner label="Signing in" /> : null}
        Log in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New here?{' '}
        <Link
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={
            (next ? withNext(ROUTES.register, next) : ROUTES.register) as Route
          }
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
