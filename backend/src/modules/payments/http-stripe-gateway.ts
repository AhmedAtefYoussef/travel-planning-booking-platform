import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import {
  StripeApiError,
  type IntentStatus,
  type PaymentIntentInfo,
  type RefundInfo,
  type StripeGateway,
} from './stripe-gateway';

const API = 'https://api.stripe.com/v1';
const TIMEOUT_MS = 15_000;
const ACCOUNT_TIMEOUT_MS = 5_000;

interface StripeIntentBody {
  id: string;
  client_secret: string;
  status: IntentStatus;
  amount: number;
  currency: string;
  /** Present as an object when requested with expand[]=latest_charge. */
  latest_charge?: { created?: number } | string | null;
}

/**
 * STRIPE_GATEWAY over Stripe's REST API with Node's fetch (no SDK dependency). The key is a test-mode
 * key (env validation refuses anything but sk_test_), and only ids, amount, currency and status are
 * read back; card data never passes through this server (Stripe Elements on the frontend).
 */
@Injectable()
export class HttpStripeGateway implements StripeGateway {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async createPaymentIntent(input: {
    amountMinor: number;
    currency: string;
    metadata: Record<string, string>;
    idempotencyKey: string;
  }): Promise<PaymentIntentInfo> {
    const form: Record<string, string> = {
      amount: String(input.amountMinor),
      currency: input.currency.toLowerCase(),
      'automatic_payment_methods[enabled]': 'true',
      // No redirect-based methods: cards (with 3-D Secure in a modal) only, so confirming needs no
      // return_url, e.g. `stripe payment_intents confirm <pi> --payment-method pm_card_visa`.
      'automatic_payment_methods[allow_redirects]': 'never',
    };
    for (const [k, v] of Object.entries(input.metadata)) {
      form[`metadata[${k}]`] = v;
    }
    return toIntent(
      await this.call<StripeIntentBody>(
        'POST',
        '/payment_intents',
        form,
        input.idempotencyKey,
      ),
    );
  }

  async retrievePaymentIntent(id: string): Promise<PaymentIntentInfo> {
    return toIntent(
      await this.call<StripeIntentBody>(
        'GET',
        `/payment_intents/${encodeURIComponent(id)}?expand[]=latest_charge`,
      ),
    );
  }

  /** Short timeout: this runs at boot and must never hold the app up (PAY-01). */
  async retrieveAccountId(): Promise<string> {
    const body = await this.call<{ id?: string }>(
      'GET',
      '/account',
      undefined,
      undefined,
      ACCOUNT_TIMEOUT_MS,
    );
    if (typeof body?.id !== 'string') {
      throw new StripeApiError(
        'Stripe answered without an account',
        502,
        'network_error',
      );
    }
    return body.id;
  }

  /**
   * No idempotency key: Stripe replays a key's first answer (errors included) for 24 hours, which would
   * keep a still-payable intent "uncancellable". A repeated cancel is safe without one: Stripe answers
   * payment_intent_unexpected_state, which the caller handles by reading the intent.
   */
  async cancelPaymentIntent(id: string): Promise<PaymentIntentInfo> {
    return toIntent(
      await this.call<StripeIntentBody>(
        'POST',
        `/payment_intents/${encodeURIComponent(id)}/cancel`,
        {},
      ),
    );
  }

  async createRefund(input: {
    paymentIntentId: string;
    amountMinor?: number;
    metadata: Record<string, string>;
    idempotencyKey: string;
  }): Promise<RefundInfo> {
    const form: Record<string, string> = {
      payment_intent: input.paymentIntentId,
    };
    if (input.amountMinor !== undefined)
      form.amount = String(input.amountMinor);
    for (const [k, v] of Object.entries(input.metadata)) {
      form[`metadata[${k}]`] = v;
    }
    const body = await this.call<{
      id: string;
      status: string;
      failure_reason?: string | null;
    }>('POST', '/refunds', form, input.idempotencyKey);
    if (typeof body?.id !== 'string' || typeof body.status !== 'string') {
      // A 2xx whose body was cut off: retryable, and the idempotency key makes the retry safe.
      throw new StripeApiError(
        'Stripe answered without a refund',
        502,
        'network_error',
      );
    }
    return {
      id: body.id,
      status: body.status,
      failureReason: body.failure_reason ?? null,
    };
  }

  private async call<T>(
    method: 'GET' | 'POST',
    path: string,
    form?: Record<string, string>,
    idempotencyKey?: string,
    timeoutMs: number = TIMEOUT_MS,
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.get('STRIPE_SECRET_KEY', { infer: true })}`,
    };
    if (method === 'POST') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    }
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers,
        body:
          method === 'POST'
            ? new URLSearchParams(form ?? {}).toString()
            : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      throw new StripeApiError(
        `Stripe could not be reached: ${e instanceof Error ? e.message : String(e)}`,
        503,
        'network_error',
      );
    }
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string; code?: string };
    } & T;
    if (!res.ok) {
      throw new StripeApiError(
        body.error?.message ?? `Stripe answered ${res.status}`,
        res.status,
        body.error?.code ?? null,
      );
    }
    return body;
  }
}

function toIntent(b: StripeIntentBody): PaymentIntentInfo {
  if (typeof b?.id !== 'string' || typeof b.status !== 'string') {
    // A 2xx whose body was cut off or unreadable: treat it like a network failure (retryable).
    throw new StripeApiError(
      'Stripe answered without a PaymentIntent',
      502,
      'network_error',
    );
  }
  return {
    id: b.id,
    clientSecret: b.client_secret,
    status: b.status,
    amountMinor: b.amount,
    currency: b.currency.toUpperCase(),
    ...(typeof b.latest_charge === 'object' &&
    typeof b.latest_charge?.created === 'number'
      ? { succeededAt: new Date(b.latest_charge.created * 1000) }
      : {}),
  };
}
