'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { FormField } from '@/shared/ui/form-field';
import { deactivateAccount } from '../api/account-api';
import { isUpcomingBookingsBlock } from '../model/errors';
import { PasswordInput } from './password-input';

/**
 * ACC-12: self-deactivation, confirmed with the password (GEN-03). The API refuses while the user has
 * an upcoming Confirmed booking (409 UPCOMING_BOOKINGS_EXIST); the block is explained with a link to
 * the bookings. On success every session ends and the user is signed out. Only travellers (USER) may
 * deactivate themselves; the API answers 403 for admins and moderators.
 */
export function DeactivateAccount() {
  const router = useRouter();
  const { reload } = useAuth();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  function reset(open: boolean) {
    if (!open) {
      setPassword('');
      setFieldError(null);
    }
  }

  async function confirm() {
    setFieldError(null);
    if (!password) {
      setFieldError('Enter your password to confirm.');
      throw new Error('Enter your password to confirm.');
    }
    try {
      await deactivateAccount(password);
    } catch (error) {
      if (isUpcomingBookingsBlock(error)) {
        setBlocked(true);
        // The API's sentence says how many bookings block it and what to do.
        throw new Error((error as Error).message);
      }
      if (isApiError(error) && error.fieldErrors.password) {
        setFieldError(error.fieldErrors.password);
        throw new Error('Check your password and try again.');
      }
      throw new Error(describeApiError(error).message);
    }
    toast.success('Your account is deactivated. You have been signed out.');
    await reload();
    router.replace(ROUTES.home as Route);
    router.refresh();
  }

  return (
    <section
      aria-labelledby="deactivate-heading"
      className="grid gap-3 rounded-xl border border-destructive/30 p-4"
    >
      <h2
        id="deactivate-heading"
        className="font-heading text-lg font-semibold"
      >
        Deactivate account
      </h2>
      <p className="text-sm text-muted-foreground">
        You will be signed out everywhere and will not be able to log in again.
        Your public posts and public itineraries will be hidden. Your comments
        and reviews stay visible as &quot;Deleted user&quot;. You cannot
        deactivate while you have an upcoming confirmed booking or one still
        awaiting payment.
      </p>
      {blocked ? (
        <p role="status" className="text-sm">
          See your upcoming trips in{' '}
          <Link
            href={ROUTES.bookings as Route}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            My bookings
          </Link>
          .
        </p>
      ) : null}
      <div>
        <ConfirmDialog
          trigger={<Button variant="destructive">Deactivate my account</Button>}
          title="Deactivate your account?"
          description="This signs you out on every device. You cannot undo it yourself."
          confirmLabel="Deactivate"
          destructive
          onOpenChange={reset}
          onConfirm={confirm}
        >
          <FormField label="Password" required error={fieldError ?? undefined}>
            {(control) => (
              <PasswordInput
                {...control}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            )}
          </FormField>
        </ConfirmDialog>
      </div>
    </section>
  );
}
