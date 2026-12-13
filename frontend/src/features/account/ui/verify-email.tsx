'use client';

import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';
import { ROUTES } from '@/shared/config/routes';
import { Button } from '@/shared/ui/button';
import { FormAlert } from '@/shared/ui/form-alert';
import { Spinner } from '@/shared/ui/spinner';
import { verifyEmail } from '../api/account-api';

type State =
  | { kind: 'working' }
  | { kind: 'done'; message: string }
  | { kind: 'failed'; message: string };

export const MISSING_TOKEN =
  'This verification link is incomplete. Open the link from the email again, or request a new one.';

/**
 * ACC-02: verifies the email from the emailed link (`?token=`) as soon as the page opens. The link
 * works once, so the request is sent a single time even when React re-runs the effect.
 */
export function VerifyEmail() {
  const token = useSearchParams().get('token');
  const sent = useRef(false);
  const [state, setState] = useState<State>(
    token ? { kind: 'working' } : { kind: 'failed', message: MISSING_TOKEN },
  );

  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true;
    verifyEmail(token).then(
      (message) => setState({ kind: 'done', message }),
      (error: unknown) =>
        setState({
          kind: 'failed',
          // A used, expired or replaced link comes back as a `token` field error.
          message:
            (isApiError(error) ? error.fieldErrors.token : undefined) ??
            describeApiError(error).message,
        }),
    );
  }, [token]);

  if (state.kind === 'working') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm">
        <Spinner label="Verifying" /> Verifying your email…
      </p>
    );
  }
  if (state.kind === 'failed') {
    return (
      <div className="grid gap-4">
        <FormAlert message={state.message} />
        <p className="text-sm text-muted-foreground">
          Log in and open your account to get a new link; the old one stops
          working.
        </p>
        <Button asChild>
          <Link href={ROUTES.login}>Log in</Link>
        </Button>
      </div>
    );
  }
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
        <span>{state.message}</span>
      </p>
      <Button asChild>
        <Link href={ROUTES.login}>Log in</Link>
      </Button>
    </div>
  );
}
