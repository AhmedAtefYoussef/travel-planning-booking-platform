import { describe, expect, it } from 'vitest';
import { ApiError, networkError } from '@/shared/api/errors';
import {
  isEmailTaken,
  isUpcomingBookingsBlock,
  loginErrorMessage,
} from './errors';

const apiError = (
  status: number,
  code: ApiError['code'],
  message: string,
  retryAfter?: number,
) => new ApiError({ status, code, message, retryAfter });

describe('loginErrorMessage (ACC-04, ACC-05)', () => {
  it('uses one generic text for an unknown email and a wrong password', () => {
    expect(
      loginErrorMessage(
        apiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
      ),
    ).toBe('Invalid email or password.');
  });

  it('keeps the minutes left from the lockout message', () => {
    const msg =
      'Too many failed login attempts. Your account is locked for 15 minutes; try again in 14 minutes.';
    expect(loginErrorMessage(apiError(403, 'ACCOUNT_LOCKED', msg))).toBe(msg);
  });

  it('explains a suspended account', () => {
    expect(loginErrorMessage(apiError(403, 'ACCOUNT_SUSPENDED', 'x'))).toBe(
      'Your account is suspended. Please contact support.',
    );
  });

  it('asks to wait on 429, with Retry-After when sent', () => {
    expect(loginErrorMessage(apiError(429, 'TOO_MANY_REQUESTS', 'x', 42))).toBe(
      'Please wait 42 seconds and try again.',
    );
    expect(loginErrorMessage(apiError(429, 'TOO_MANY_REQUESTS', 'x'))).toBe(
      'Please wait a moment and try again.',
    );
  });

  it('reports a network failure', () => {
    expect(loginErrorMessage(networkError())).toMatch(
      /Could not reach the server/,
    );
  });
});

describe('error classifiers', () => {
  it('spots a taken email and the upcoming-bookings block', () => {
    expect(isEmailTaken(apiError(409, 'EMAIL_ALREADY_REGISTERED', 'x'))).toBe(
      true,
    );
    expect(isEmailTaken(apiError(409, 'CONFLICT', 'x'))).toBe(false);
    expect(
      isUpcomingBookingsBlock(apiError(409, 'UPCOMING_BOOKINGS_EXIST', 'x')),
    ).toBe(true);
    expect(isUpcomingBookingsBlock(new Error('x'))).toBe(false);
  });
});
