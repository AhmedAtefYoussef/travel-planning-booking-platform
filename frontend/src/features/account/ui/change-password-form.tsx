'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { applyApiErrors } from '@/shared/forms/api-errors';
import { DiscardChangesLink } from '@/shared/forms/discard-changes-link';
import { useUnsavedChanges } from '@/shared/forms/use-unsaved-changes';
import { formErrorFor } from '@/shared/forms/use-save';
import type { Role } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { FormField } from '@/shared/ui/form-field';
import { Spinner } from '@/shared/ui/spinner';
import { changePassword } from '../api/account-api';
import { hardNavigate } from '../model/hard-navigate';
import { returnPath } from '../model/landing';
import {
  CHANGE_PASSWORD_FIELDS,
  PASSWORD_HINT,
  changePasswordSchema,
  type ChangePasswordValues,
} from '../model/schemas';
import { PasswordInput } from './password-input';

const EMPTY: ChangePasswordValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

/**
 * ACC-08: change the password with the current one. The API keeps this session and signs out every
 * other device. After a forced change (ACC-07a, ACC-13) the user continues to where they were going.
 */
export function ChangePasswordForm({
  forced,
  role,
}: {
  /** The admin-set temporary password must be replaced before anything else works. */
  forced: boolean;
  role: Role;
}) {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { reload } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const dirty = isDirty && !isSubmitting;
  useUnsavedChanges(dirty);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await changePassword(values.currentPassword, values.newPassword);
    } catch (error) {
      setFormError(
        formErrorFor(
          error,
          applyApiErrors(error, form.setError, CHANGE_PASSWORD_FIELDS),
        ),
      );
      return;
    }
    form.reset(EMPTY);
    toast.success(
      'Password changed. Other devices were signed out; this one stays signed in.',
    );
    if (forced) {
      await reload();
      // A full load: the router cache still holds redirects to this page from before the change.
      hardNavigate(returnPath(next, role));
      return;
    }
    router.refresh();
  });

  return (
    <form noValidate onSubmit={onSubmit} className="grid max-w-md gap-4">
      <FormAlert message={formError} />
      <FormField
        label={forced ? 'Temporary password' : 'Current password'}
        required
        error={errors.currentPassword?.message}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('currentPassword')}
            autoComplete="current-password"
          />
        )}
      </FormField>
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
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Spinner label="Saving" /> : null}
          Change password
        </Button>
        {forced ? null : (
          <DiscardChangesLink href={ROUTES.account} dirty={dirty} />
        )}
      </div>
    </form>
  );
}
