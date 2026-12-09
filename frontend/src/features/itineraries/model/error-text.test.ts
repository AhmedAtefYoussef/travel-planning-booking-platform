import { describe, expect, it } from 'vitest';
import { ApiError, networkError } from '@/shared/api/errors';
import { errorText, withErrorText } from './error-text';

describe('errorText (GEN-16)', () => {
  it('asks to sign in again after a lost session', () => {
    const e = new ApiError({
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Authentication required',
    });
    expect(errorText(e)).toBe('Please sign in again to continue.');
  });

  it('keeps the offline message for a network failure', () => {
    expect(errorText(networkError())).toMatch(/connection/i);
  });

  it('falls back to a generic message for anything that is not an API error', () => {
    expect(errorText(new TypeError('boom'))).toBe(
      'Something went wrong. Please try again.',
    );
  });

  it('wraps the text in an Error for dialogs that show error.message', () => {
    const wrapped = withErrorText(
      new ApiError({
        status: 401,
        code: 'UNAUTHENTICATED',
        message: 'x',
      }),
    );
    expect(wrapped).toBeInstanceOf(Error);
    expect(wrapped.message).toBe('Please sign in again to continue.');
  });
});
