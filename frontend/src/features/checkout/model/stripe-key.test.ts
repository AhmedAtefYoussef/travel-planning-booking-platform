import { describe, expect, it, vi } from 'vitest';
import {
  KEYS_MISMATCH_DEV_MESSAGE,
  createStripeLoader,
  isMisconfiguredError,
  paymentFormError,
  resolvePublishableKey,
} from './stripe-key';

describe('PAY-01 publishable key source', () => {
  it('prefers the key from the payment response over the env fallback', () => {
    expect(resolvePublishableKey('pk_test_api', 'pk_test_env')).toBe(
      'pk_test_api',
    );
  });

  it('falls back to NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY when the API sends none', () => {
    expect(resolvePublishableKey(undefined, 'pk_test_env')).toBe('pk_test_env');
    expect(resolvePublishableKey('', 'pk_test_env')).toBe('pk_test_env');
  });

  it('is null when neither is set', () => {
    expect(resolvePublishableKey(undefined, undefined)).toBeNull();
  });

  it('loads Stripe once per key, not once globally', async () => {
    const load = vi.fn((key: string) =>
      Promise.resolve({ key } as unknown as null),
    );
    const get = createStripeLoader(load);
    const a1 = get('pk_test_a');
    expect(get('pk_test_a')).toBe(a1);
    const b = get('pk_test_b');
    expect(b).not.toBe(a1);
    expect(load).toHaveBeenCalledTimes(2);
    await expect(b).resolves.toMatchObject({ key: 'pk_test_b' });
  });
});

describe('PAY-01 payment form error message', () => {
  it('tells developers in development builds to run stripe:check', () => {
    const e = paymentFormError(true);
    expect(e.message).toBe(KEYS_MISMATCH_DEV_MESSAGE);
    expect(e.message).toContain('npm run stripe:check');
  });

  it('keeps the generic message in production', () => {
    const e = paymentFormError(false);
    expect(e.title).toBe('The payment form could not load');
    expect(e.message).not.toContain('stripe:check');
    expect(e.message).toContain('Your booking is still held');
  });

  it('recognises the API misconfiguration error by its code', () => {
    expect(isMisconfiguredError({ code: 'PAYMENT_MISCONFIGURED' })).toBe(true);
    expect(isMisconfiguredError({ code: 'SERVICE_UNAVAILABLE' })).toBe(false);
    expect(isMisconfiguredError(null)).toBe(false);
  });
});
