import { HttpStatus } from '@nestjs/common';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../errors/error-codes';
import type { AuthUser } from './auth.types';

/**
 * ACC-02: refuses to book (403 EMAIL_NOT_VERIFIED) while the account still has to verify its email.
 * `emailUnverified` is filled in by the session validator on every request, so a user who just
 * opened the link can book from the next request on.
 */
export function assertEmailVerified(user: AuthUser): void {
  if (!user.emailUnverified) return;
  throw new AppException(
    HttpStatus.FORBIDDEN,
    ErrorCode.EMAIL_NOT_VERIFIED,
    'Verify your email before booking. Open the link we emailed you, or request a new one.',
  );
}
