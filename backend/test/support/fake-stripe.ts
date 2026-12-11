import { randomBytes } from 'node:crypto';
import type {
  IntentStatus,
  PaymentIntentInfo,
  RefundInfo,
  StripeGateway,
} from '../../src/modules/payments/stripe-gateway';
import { StripeApiError } from '../../src/modules/payments/stripe-gateway';

/**
 * In-memory Stripe for e2e tests (ADR-0003): PaymentIntents and refunds with Stripe's idempotency and
 * state rules, and a call log so tests can assert what reached "Stripe". No network.
 */
export class FakeStripe implements StripeGateway {
  readonly intents = new Map<
    string,
    PaymentIntentInfo & { metadata: Record<string, string> }
  >();
  readonly refunds: (RefundInfo & {
    paymentIntentId: string;
    amountMinor?: number;
    metadata: Record<string, string>;
    idempotencyKey: string;
  })[] = [];
  /** The status Stripe gives a new refund (PAY-03); test-mode card refunds may also be 'succeeded' at once. */
  refundStatus = 'pending';
  readonly calls: string[] = [];
  /** Stripe scopes idempotency keys per endpoint and rejects a reused key with other parameters. */
  private readonly intentKeys = new Map<
    string,
    { id: string; params: string }
  >();
  private readonly refundKeys = new Map<string, string>();
  /**
   * When above 0, creating a PaymentIntent takes this long, and a second request with a key that is
   * still being created is rejected with Stripe's 409 `idempotency_key_in_use` (real Stripe does this
   * for requests that overlap in time).
   */
  createLatencyMs = 0;
  private readonly keysInFlight = new Set<string>();
  /** Set to make the next call throw, e.g. a Stripe outage. */
  failNext: Error | null = null;

  private check(call: string): void {
    this.calls.push(call);
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      throw e;
    }
  }

  async createPaymentIntent(input: {
    amountMinor: number;
    currency: string;
    metadata: Record<string, string>;
    idempotencyKey: string;
  }): Promise<PaymentIntentInfo> {
    if (this.createLatencyMs > 0) {
      if (this.keysInFlight.has(input.idempotencyKey)) {
        this.calls.push('create');
        throw new StripeApiError(
          'There is currently another in-progress request using this Stripe idempotency key.',
          409,
          'idempotency_key_in_use',
        );
      }
      this.keysInFlight.add(input.idempotencyKey);
      try {
        await new Promise((r) => setTimeout(r, this.createLatencyMs));
        return await this.createNow(input);
      } finally {
        this.keysInFlight.delete(input.idempotencyKey);
      }
    }
    return this.createNow(input);
  }

  private createNow(input: {
    amountMinor: number;
    currency: string;
    metadata: Record<string, string>;
    idempotencyKey: string;
  }): Promise<PaymentIntentInfo> {
    this.check('create');
    const params = JSON.stringify([input.amountMinor, input.currency]);
    const existing = this.intentKeys.get(input.idempotencyKey);
    if (existing) {
      if (existing.params !== params) {
        return Promise.reject(
          new StripeApiError(
            'Keys for idempotent requests can only be used with the same parameters they were first used with.',
            400,
            'idempotency_error',
          ),
        );
      }
      return Promise.resolve(this.view(existing.id));
    }
    const id = `pi_${randomBytes(12).toString('hex')}`;
    this.intents.set(id, {
      id,
      clientSecret: `${id}_secret_${randomBytes(8).toString('hex')}`,
      status: 'requires_payment_method',
      amountMinor: input.amountMinor,
      currency: input.currency,
      metadata: input.metadata,
    });
    this.intentKeys.set(input.idempotencyKey, { id, params });
    return Promise.resolve(this.view(id));
  }

  /** The account the fake secret key belongs to (PAY-01 key pairing). */
  accountId = 'acct_1FakeAcct000001';

  retrieveAccountId(): Promise<string> {
    this.check('account');
    return Promise.resolve(this.accountId);
  }

  retrievePaymentIntent(id: string): Promise<PaymentIntentInfo> {
    this.check('retrieve');
    return Promise.resolve(this.view(id));
  }

  cancelPaymentIntent(id: string): Promise<PaymentIntentInfo> {
    this.check('cancel');
    const pi = this.get(id);
    if (pi.status === 'succeeded' || pi.status === 'canceled') {
      return Promise.reject(
        new StripeApiError(
          `You cannot cancel this PaymentIntent because it has a status of ${pi.status}.`,
          400,
          'payment_intent_unexpected_state',
        ),
      );
    }
    pi.status = 'canceled';
    return Promise.resolve(this.view(id));
  }

  createRefund(input: {
    paymentIntentId: string;
    amountMinor?: number;
    metadata: Record<string, string>;
    idempotencyKey: string;
  }): Promise<RefundInfo> {
    this.check('refund');
    const existing = this.refunds.find(
      (r) => r.id === this.refundKeys.get(input.idempotencyKey),
    );
    if (existing)
      return Promise.resolve({
        id: existing.id,
        status: existing.status,
        failureReason: existing.failureReason ?? null,
      });
    if (this.get(input.paymentIntentId).status !== 'succeeded') {
      return Promise.reject(
        new StripeApiError(
          'This PaymentIntent does not have a successful charge to refund.',
          400,
          'charge_not_refundable',
        ),
      );
    }
    const refund = {
      id: `re_${randomBytes(12).toString('hex')}`,
      status: this.refundStatus,
      failureReason: null,
      paymentIntentId: input.paymentIntentId,
      amountMinor: input.amountMinor,
      metadata: input.metadata,
      idempotencyKey: input.idempotencyKey,
    };
    this.refunds.push(refund);
    this.refundKeys.set(input.idempotencyKey, refund.id);
    return Promise.resolve({
      id: refund.id,
      status: refund.status,
      failureReason: null,
    });
  }

  /** Stripe moves a refund on (e.g. succeeded, or failed with a failure_reason code). */
  setRefundStatus(id: string, status: string, failureReason?: string): void {
    const refund = this.refunds.find((r) => r.id === id);
    if (!refund) throw new Error(`No such refund: ${id}`);
    refund.status = status;
    refund.failureReason = failureReason ?? null;
  }

  /** The data.object of a refund.created / refund.updated / refund.failed event for this refund. */
  refundObject(id: string): Record<string, unknown> {
    const refund = this.refunds.find((r) => r.id === id);
    if (!refund) throw new Error(`No such refund: ${id}`);
    return {
      id: refund.id,
      object: 'refund',
      status: refund.status,
      amount: refund.amountMinor,
      payment_intent: refund.paymentIntentId,
      failure_reason: refund.failureReason,
      metadata: refund.metadata,
    };
  }

  /** What a customer paying in Stripe Elements would cause. */
  setStatus(id: string, status: IntentStatus, succeededAt?: Date): void {
    const pi = this.get(id);
    pi.status = status;
    if (succeededAt) pi.succeededAt = succeededAt;
  }

  private get(id: string) {
    const pi = this.intents.get(id);
    if (!pi)
      throw new StripeApiError(
        `No such payment_intent: '${id}'`,
        404,
        'resource_missing',
      );
    return pi;
  }

  private view(id: string): PaymentIntentInfo {
    const {
      id: piId,
      clientSecret,
      status,
      amountMinor,
      currency,
      succeededAt,
    } = this.get(id);
    return {
      id: piId,
      clientSecret,
      status,
      amountMinor,
      currency,
      ...(succeededAt ? { succeededAt } : {}),
    };
  }
}
