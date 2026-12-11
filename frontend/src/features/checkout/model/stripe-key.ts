import type { Stripe } from '@stripe/stripe-js';

/**
 * PAY-01: which Stripe publishable key the checkout uses. The API returns the key with every payment
 * (single source of truth, always from the same Stripe account as its secret key);
 * NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is only a fallback for an API that does not send one.
 */
export function resolvePublishableKey(
  fromPayment: string | undefined | null,
  fromEnv: string | undefined,
): string | null {
  return fromPayment || fromEnv || null;
}

/** loadStripe, cached per key (a different key must never reuse another account's Stripe instance). */
export function createStripeLoader(
  load: (key: string) => Promise<Stripe | null>,
): (key: string) => Promise<Stripe | null> {
  const cache = new Map<string, Promise<Stripe | null>>();
  return (key) => {
    let loaded = cache.get(key);
    if (!loaded) {
      loaded = load(key);
      cache.set(key, loaded);
    }
    return loaded;
  };
}

export const KEYS_MISMATCH_DEV_MESSAGE =
  "Stripe keys don't match: run npm run stripe:check";

export interface PaymentFormError {
  title: string;
  message: string;
}

const GENERIC_LOAD_ERROR: PaymentFormError = {
  title: 'The payment form could not load',
  message: 'Check your connection and try again. Your booking is still held.',
};

/**
 * What to show when the payment form cannot start (the API says PAYMENT_MISCONFIGURED) or Elements
 * fires onLoadError. Developers see the likely cause in development builds; production keeps the generic
 * text and never mentions configuration.
 */
export function paymentFormError(isDevelopment: boolean): PaymentFormError {
  return isDevelopment
    ? { ...GENERIC_LOAD_ERROR, message: KEYS_MISMATCH_DEV_MESSAGE }
    : GENERIC_LOAD_ERROR;
}

/** The API's 503 for a publishable key and secret key from different Stripe accounts. */
export function isMisconfiguredError(e: unknown): boolean {
  return (
    typeof e === 'object' &&
    e !== null &&
    (e as { code?: unknown }).code === 'PAYMENT_MISCONFIGURED'
  );
}
