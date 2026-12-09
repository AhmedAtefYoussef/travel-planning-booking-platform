/**
 * Account-specific error wording (GEN-16). The API's codes decide the message, never its text,
 * except where the API's own sentence is the clearest (the lockout says how many minutes are left).
 */
import { describeApiError } from '@/shared/api/describe-error';
import { isApiError } from '@/shared/api/errors';

/**
 * ACC-04 / ACC-05: login failures. An unknown email and a wrong password get the same generic text,
 * a locked account says when to retry, a suspended account says so.
 */
export function loginErrorMessage(error: unknown): string {
  if (!isApiError(error)) return describeApiError(error).message;
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return 'Invalid email or password.';
    case 'ACCOUNT_LOCKED':
      return error.message;
    case 'ACCOUNT_SUSPENDED':
      return 'Your account is suspended. Please contact support.';
    case 'TOO_MANY_REQUESTS':
      return describeApiError(error).message;
    default: {
      const { message, hint } = describeApiError(error);
      return hint ? `${message} ${hint}` : message;
    }
  }
}

/** ACC-01: a taken email names no field in the response but belongs under the email input (GEN-02). */
export function isEmailTaken(error: unknown): boolean {
  return isApiError(error) && error.code === 'EMAIL_ALREADY_REGISTERED';
}

/** ACC-12: the deactivation block gets its own explanation and a way forward. */
export function isUpcomingBookingsBlock(error: unknown): boolean {
  return isApiError(error) && error.code === 'UPCOMING_BOOKINGS_EXIST';
}
