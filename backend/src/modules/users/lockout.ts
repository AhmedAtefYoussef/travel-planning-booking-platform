import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';

/** ACC-05 (workbook values): 5 consecutive failed logins lock the account for 15 minutes. */
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;
export const LOCKOUT_MS = LOCKOUT_MINUTES * 60_000;

/** ACC-05 lockout message, with the minutes left so the user knows when to retry. */
export const accountLocked = (until: Date, now: Date): AppException => {
  const minutes = Math.max(
    1,
    Math.ceil((until.getTime() - now.getTime()) / 60_000),
  );
  return new AppException(
    HttpStatus.FORBIDDEN,
    ErrorCode.ACCOUNT_LOCKED,
    `Too many failed login attempts. Your account is locked for ${LOCKOUT_MINUTES} minutes; ` +
      `try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
  );
};

/** ACC-05: more password checks of one account are being made at this instant than the lockout allows. */
export const tooManyAttempts = (): AppException =>
  new AppException(
    HttpStatus.TOO_MANY_REQUESTS,
    ErrorCode.TOO_MANY_REQUESTS,
    'Too many login attempts are in progress for this account; please try again in a few seconds',
  );
