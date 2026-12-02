import { Injectable } from '@nestjs/common';
import type { AppException } from '../../common/errors/app.exception';
import { PasswordService } from '../../common/security/password.service';
import {
  accountLocked,
  LOCKOUT_MS,
  MAX_FAILED_LOGINS,
  tooManyAttempts,
} from './lockout';
import { SessionsService } from './sessions.service';
import { UsersService } from './users.service';

/**
 * ACC-05 for the endpoints that ask for the current password again (change password ACC-08, deactivate
 * account ACC-12). A wrong answer counts toward the same lockout as a wrong login password, so a stolen
 * session cannot guess the password. The 5th wrong answer locks the account and ends every session.
 */
@Injectable()
export class PasswordConfirmationService {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
  ) {}

  /**
   * Resolves when `password` matches `passwordHash`. Otherwise throws `wrongAnswer()` (the endpoint's own
   * 400), or ACCOUNT_LOCKED when this answer or an earlier lock closes the account. A right answer resets
   * the counter the way a successful login does.
   */
  async confirm(
    userId: string,
    password: string,
    passwordHash: string,
    wrongAnswer: () => AppException,
    now = new Date(),
  ): Promise<void> {
    const attempt = await this.users.claimLoginAttempt(
      userId,
      MAX_FAILED_LOGINS,
      now,
    );
    if (attempt === null) {
      const lock = await this.users.activeLockOf(userId, now);
      if (lock) throw accountLocked(lock, now);
      throw tooManyAttempts();
    }
    if (!(await this.passwords.verify(password, passwordHash))) {
      if (attempt >= MAX_FAILED_LOGINS) {
        const lock = await this.users.lockAfterLimit(
          userId,
          MAX_FAILED_LOGINS,
          LOCKOUT_MS,
          now,
        );
        if (lock) {
          await this.sessions.revokeAllForUser(userId, {}, now);
          throw accountLocked(lock, now);
        }
      }
      throw wrongAnswer();
    }
    // A lock set by parallel failures while this password was checked still applies.
    if (!(await this.users.releaseLoginAttempts(userId, now))) {
      const lock = await this.users.activeLockOf(userId, now);
      throw accountLocked(lock ?? new Date(now.getTime() + LOCKOUT_MS), now);
    }
  }
}
