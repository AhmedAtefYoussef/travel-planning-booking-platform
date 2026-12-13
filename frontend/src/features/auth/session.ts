import 'server-only';
import type { Route } from 'next';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { serverApi } from '@/shared/api/server';
import type { Role, UserProfile } from '@/shared/api/types';
import { canAccess } from './model/roles';

/** The API answered GET /auth/me with 429: the visitor is not signed out, the API is just busy. */
export class SessionRateLimitedError extends Error {
  constructor() {
    super('GET /api/auth/me failed with 429');
    this.name = 'SessionRateLimitedError';
  }
}

/** Where a page sends the visitor when the API is rate limiting, instead of the generic error page (GEN-16). */
export const BUSY_PATH = '/busy';

/**
 * The signed-in user for this request, or null (ACC-19: the API's GET /auth/me is the only source).
 * Memoised per request with React `cache`, so layouts and pages can all ask without extra calls.
 */
export const getSession = cache(async (): Promise<UserProfile | null> => {
  const client = await serverApi();
  const { data, response } = await client.GET('/api/auth/me');
  if (response.ok && data) return data;
  if (response.status === 401 || response.status === 403) return null;
  // 429 must not read as "signed out": that would send a signed-in visitor to refresh and log in.
  if (response.status === 429) throw new SessionRateLimitedError();
  throw new Error(`GET /api/auth/me failed with ${response.status}`);
});

/**
 * Page-level guard, the second line of defence after proxy.ts (which already sent guests to log in
 * and wrong roles to a 404 with the right HTTP status). Use it close to the data a page renders.
 */
export async function requireUser(pathname: string): Promise<UserProfile> {
  let user: UserProfile | null;
  try {
    user = await getSession();
  } catch (error) {
    // Say so plainly, with a way back (a thrown error would only show a digest in production).
    if (error instanceof SessionRateLimitedError)
      redirect(
        `${BUSY_PATH}?${new URLSearchParams({ next: pathname })}` as Route,
      );
    throw error;
  }
  if (!user)
    redirect(`/session/refresh?${new URLSearchParams({ next: pathname })}`);
  if (!canAccess(pathname, user.role)) notFound();
  return user;
}

export function hasRole(user: UserProfile | null, ...roles: Role[]): boolean {
  return !!user && roles.includes(user.role);
}
