/** Which admin actions apply to an account row, plus the shared wording of action results. Pure. */
import { isApiError } from '@/shared/api/errors';
import type { AdminAccount } from './types';

export type AccountActionSet = {
  suspend: boolean;
  reactivate: boolean;
  resetPassword: boolean;
};

/**
 * Suspend and reactivate apply to users and moderators only (never to admins) and never to a
 * deactivated account (ACC-16). A password can be reset for every role except admins (ACC-07a).
 * The API enforces the same rules again (ACC-11); this only hides buttons that cannot work.
 */
export function accountActions(
  account: Pick<AdminAccount, 'role' | 'status'>,
): AccountActionSet {
  const isAdmin = account.role === 'ADMIN';
  return {
    suspend: !isAdmin && account.status === 'ACTIVE',
    reactivate: !isAdmin && account.status === 'SUSPENDED',
    resetPassword: !isAdmin,
  };
}

export const REASON_MAX = 500;

/** The optional reason as the API wants it: trimmed, and left out when empty. */
export function reasonBody(reason: string): { reason?: string } {
  const trimmed = reason.trim();
  return trimmed ? { reason: trimmed } : {};
}

/** Key of one provider in a names lookup: `AIRLINE:<id>`. */
export function providerKey(
  provider: NonNullable<AdminAccount['assignedProvider']>,
): string {
  return `${provider.type}:${provider.providerId}`;
}

/**
 * `Airline · EgyptAir`: the provider a moderator manages (the API sends its type and id only). Falls
 * back to the id when the name could not be looked up, so the row never loses the information.
 */
export function assignedProviderLabel(
  provider: AdminAccount['assignedProvider'],
  names: Readonly<Record<string, string>> = {},
): string | null {
  if (!provider) return null;
  const kind = provider.type === 'AIRLINE' ? 'Airline' : 'Hotel';
  return `${kind} · ${names[providerKey(provider)] ?? provider.providerId}`;
}

/** A short message for a failed admin action; the API's own message is used where it is specific. */
export function describeActionError(error: unknown): string {
  if (!isApiError(error)) return 'Something went wrong. Please try again.';
  switch (error.code) {
    case 'NOT_FOUND':
      return 'This item no longer exists. Refresh the page.';
    case 'FORBIDDEN':
      return 'You are not allowed to do this.';
    case 'CONFLICT':
      return `${error.message} Refresh the page to see the current state.`;
    default:
      return error.message;
  }
}
