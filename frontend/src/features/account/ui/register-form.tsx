'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth, withNext } from '@/features/auth';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { formErrorFor } from '@/shared/forms/use-save';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Spinner } from '@/shared/ui/spinner';
import { login, register } from '../api/account-api';
import { isEmailTaken } from '../model/errors';
import { landingAfterLogin } from '../model/landing';
import {
  PASSWORD_HINT,
  REGISTER_FIELDS,
  registerSchema,
  type RegisterValues,
} from '../model/schemas';
import { PasswordInput } from './password-input';

/**
 * ACC-01: a guest creates a USER account (name, unique email, password rules, mandatory consent).
 * The API does not log in on registration, so the form logs in right after and continues to the
 * page the guest wanted (ACC-10).
 */
export function RegisterForm() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { reload } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', acceptTerms: false },
  });
  const { errors, isSubmitting } = form.formState;
  const loginHref = (
    next ? withNext(ROUTES.login, next) : ROUTES.login
  ) as Route;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await register(values);
    } catch (error) {
      if (isEmailTaken(error)) {
        form.setError(
          'email',
          {
            type: 'server',
            message: 'This email is already registered. Log in instead.',
          },
          { shouldFocus: true },
        );
        return;
      }
      setFormError(
        formErrorFor(
          error,
          applyApiErrors(error, form.setError, REGISTER_FIELDS),
        ),
      );
      return;
    }

    toast.success('Your account is ready.');
    try {
      const result = await login(values.email, values.password);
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
    } catch {
      // The account exists; if the automatic login fails the user can still log in by hand.
      router.replace(loginHref);
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="grid gap-4">
      <FormAlert message={formError} />
      <FormField label="Name" required error={errors.name?.message}>
        {(control) => (
          <Input {...control} {...form.register('name')} autoComplete="name" />
        )}
      </FormField>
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
      <FormField
        label="Password"
        required
        hint={PASSWORD_HINT}
        error={errors.password?.message}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('password')}
            autoComplete="new-password"
          />
        )}
      </FormField>

      <div className="grid gap-1.5">
        <div className="flex items-start gap-2">
          <Controller
            control={form.control}
            name="acceptTerms"
            render={({ field }) => (
              <Checkbox
                id="accept-terms"
                ref={field.ref}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                onBlur={field.onBlur}
                aria-invalid={Boolean(errors.acceptTerms)}
                aria-describedby={
                  errors.acceptTerms ? 'accept-terms-error' : undefined
                }
                className="mt-0.5"
              />
            )}
          />
          <Label htmlFor="accept-terms" className="leading-snug font-normal">
            I accept the terms of service and the privacy policy.
          </Label>
        </div>
        {errors.acceptTerms ? (
          <p
            id="accept-terms-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {errors.acceptTerms.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Spinner label="Creating your account" /> : null}
        Create account
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={loginHref}
        >
          Log in
        </Link>
      </p>
    </form>
  );
}
