/**
 * Users contracts: session validation for the auth guard (ACC-06, ACC-11) and account administration
 * (ACC-15, ACC-16). Types only, no behaviour. Register under SESSION_VALIDATOR and ACCOUNT_ADMIN.
 */

import type { ClientSession } from 'mongoose';
import type { AuthUser, ProviderType, Role } from '../auth/auth.types';

/* ----------------------------------------------------------------------------------------------
 * Sessions (ACC-06, Abdelrahman). Register under SESSION_VALIDATOR; the users module provides it and
 * the global AuthGuard (common/auth) calls it on every request authenticated by the access cookie.
 * -------------------------------------------------------------------------------------------- */

/** Account status values as seen by the guard (the users module owns the AccountStatus enum). */
export type SessionAccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

/**
 * Result of a session check. When valid, `user` is rebuilt from the database (ACC-11), so a role or
 * provider change applies from the next request, not only after the access token expires.
 */
export type SessionCheck =
  | { valid: false }
  | {
      valid: true;
      user: AuthUser;
      status: SessionAccountStatus;
      /** ACC-07a, ACC-13: a temporary password must be replaced before anything else. */
      mustChangePassword: boolean;
    };

export interface SessionValidator {
  /**
   * Atomically checks that the session belongs to the user, is not revoked, has not expired and saw an
   * authenticated request within SESSION_IDLE_MINUTES, and if so records this request as its latest
   * activity (ACC-06); then loads the account (ACC-11). `valid: false` when the session can no longer
   * be used (logged out, idle, expired) or the account no longer exists.
   *
   * With `passive: true` the session is checked the same way but this request is NOT recorded as
   * activity, so a background poll (such as the notification bell) cannot keep an idle session alive.
   */
  touch(
    sessionId: string,
    userId: string,
    options?: { passive?: boolean },
  ): Promise<SessionCheck>;

  /**
   * Status of an existing account, or null when no account has this id. Used for x-dev-user stub
   * callers (TRVL-131), so a stub request naming a real account gets the same ACC-11 status and
   * ACC-07a forced-change checks as a cookie request. Never touches a session.
   */
  accountOf(userId: string): Promise<{
    status: SessionAccountStatus;
    mustChangePassword: boolean;
  } | null>;
}

/* ----------------------------------------------------------------------------------------------
 * Account administration (ACC-15, ACC-16). The users module owns accounts and sessions and provides
 * this under ACCOUNT_ADMIN. The admin module suspends and reactivates through it inside its own
 * transaction, so the status change, the session revocation, the audit entry (GEN-07) and the
 * notification (GEN-01) commit together or not at all.
 * -------------------------------------------------------------------------------------------- */

export interface AdministeredAccount {
  id: string;
  name: string;
  role: Role;
  status: SessionAccountStatus;
}

export interface AccountAdmin {
  /** The account, or null when no account has this id. */
  find(
    userId: string,
    session?: ClientSession,
  ): Promise<AdministeredAccount | null>;
  /**
   * Status-conditioned update (`{ _id, status: from }`). Returns false, changing nothing, when the
   * account is no longer in `from` (another admin changed it first).
   */
  changeStatus(
    userId: string,
    from: SessionAccountStatus,
    to: SessionAccountStatus,
    session: ClientSession,
  ): Promise<boolean>;
  /** Ends every open session of the account: its cookies and refresh tokens stop working at once. */
  revokeAllSessions(userId: string, session: ClientSession): Promise<void>;
  /** Ids of the moderators assigned to this airline or hotel (ACC-13), whatever their status. */
  moderatorsOf(
    type: ProviderType,
    providerId: string,
    session?: ClientSession,
  ): Promise<string[]>;
}
