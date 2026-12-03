'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { isApiError } from '@/shared/api/errors';
import { signInPath } from '../model/next-path';
import { useAuth } from './auth-provider';

/** Where the visitor is now (path, query and hash), to come back to after logging in. */
function currentLocation(): string {
  const { pathname, search, hash } = window.location;
  return `${pathname}${search}${hash}`;
}

/**
 * ACC-10 for restricted actions on public pages (book, review, post, like, report, clone).
 *
 * ```tsx
 * const { requireSignIn } = useRequireSignIn();
 * <Button onClick={() => requireSignIn() && openReviewForm()}>Write a review</Button>
 * ```
 *
 * `requireSignIn()` returns true for a signed-in user. A guest is sent to log in and comes back to
 * this page (or to `returnTo`, e.g. the page that holds the action) afterwards, and it returns
 * false. Links to private pages (checkout, bookings) need nothing: proxy.ts already does this.
 *
 * `signInIfUnauthenticated(error)` does the same for an API call that answered 401 because the
 * session ended while the page was open; it returns whether it redirected.
 */
export function useRequireSignIn() {
  const { state } = useAuth();
  const router = useRouter();

  const goToSignIn = useCallback(
    (returnTo?: string) => {
      router.push(signInPath(returnTo ?? currentLocation()) as Route);
    },
    [router],
  );

  const requireSignIn = useCallback(
    (returnTo?: string): boolean => {
      if (state.status === 'authenticated') return true;
      // While the session is still loading, a click goes to login too: a visitor who turns out to be
      // signed in is sent straight back by the login page.
      goToSignIn(returnTo);
      return false;
    },
    [state.status, goToSignIn],
  );

  const signInIfUnauthenticated = useCallback(
    (error: unknown, returnTo?: string): boolean => {
      if (!isApiError(error) || error.status !== 401) return false;
      goToSignIn(returnTo);
      return true;
    },
    [goToSignIn],
  );

  return useMemo(
    () => ({ requireSignIn, signInIfUnauthenticated }),
    [requireSignIn, signInIfUnauthenticated],
  );
}
