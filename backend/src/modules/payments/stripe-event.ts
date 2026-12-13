/**
 * Pure helpers for Stripe webhook events (PAY-01, PAY-03, ADR-0003): shape validation of a signature-verified
 * body, the synthetic event of the cancel job, and the amount/currency check of a captured payment.
 */
import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { REFUND_EVENTS } from './refund-status';
import type { PaymentDocument } from './schemas/payment.schema';
import type { StripeWebhookEvent } from './stripe-gateway';

/** The id prefix Stripe gives the object of an event, or null when the event type is not checked. */
function expectedIdPrefix(type: string): string | null {
  if (type.startsWith('payment_intent.')) return 'pi_';
  if (REFUND_EVENTS.includes(type)) return 're_';
  return null;
}

/** Does the event's object carry the id Stripe gives that event family (PaymentIntent or refund)? */
function namesItsObject(event: Partial<StripeWebhookEvent>): boolean {
  const prefix = expectedIdPrefix(event.type!);
  if (prefix === null) return true;
  const id = event.data!.object!.id;
  return typeof id === 'string' && id.startsWith(prefix);
}

/** The envelope: a Stripe event id, a type and an object. */
function hasEnvelope(event: Partial<StripeWebhookEvent> | null): boolean {
  return (
    !!event &&
    typeof event.id === 'string' &&
    event.id.startsWith('evt_') &&
    typeof event.type === 'string' &&
    typeof event.data?.object === 'object' &&
    event.data.object !== null
  );
}

function tryParse(rawBody: Buffer): Partial<StripeWebhookEvent> | null {
  try {
    return JSON.parse(
      rawBody.toString('utf8'),
    ) as Partial<StripeWebhookEvent> | null;
  } catch {
    return null;
  }
}

/**
 * The fields the webhook handler reads; anything else is a malformed event (400). Only called with a body
 * whose HMAC already matched. Every payment_intent.* event must name its PaymentIntent, and every refund.*
 * event its refund.
 */
export function parseStripeEvent(rawBody: Buffer): StripeWebhookEvent {
  const event = tryParse(rawBody);
  if (!hasEnvelope(event) || !namesItsObject(event!)) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.BAD_REQUEST,
      'Malformed Stripe event',
    );
  }
  return event as StripeWebhookEvent;
}

/** A synthetic succeeded event for a capture the cancel job found before its webhook (stable id). */
export function reconcileEvent(
  payment: PaymentDocument,
  paidAt?: Date,
): StripeWebhookEvent {
  return {
    id: `evt_reconcile_${payment.stripePaymentIntentId}`,
    type: 'payment_intent.succeeded',
    ...(paidAt ? { created: Math.floor(paidAt.getTime() / 1000) } : {}),
    data: {
      object: { id: payment.stripePaymentIntentId, object: 'payment_intent' },
    },
  };
}

/** The captured amount and currency must be the ones recorded (a mismatch is a loud defect, 5xx). */
export function assertSameAmount(
  event: StripeWebhookEvent,
  payment: PaymentDocument,
): void {
  const o = event.data.object;
  const amount = o.amount_received ?? o.amount;
  const amountOff =
    typeof amount === 'number' && amount !== payment.amountMinor;
  const currencyOff =
    typeof o.currency === 'string' &&
    o.currency.toUpperCase() !== payment.currency;
  if (amountOff || currencyOff) {
    throw new Error(
      `PaymentIntent ${payment.stripePaymentIntentId} captured ${amount} ${o.currency} but payment ${payment.id} expects ${payment.amountMinor} ${payment.currency}`,
    );
  }
}
