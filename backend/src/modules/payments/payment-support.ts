/**
 * Small shared pieces of the payment flow (PAY-01, ADR-0003): the open-status set, Mongo's duplicate-key
 * code, the "worth retrying" test for Stripe failures, the replay marker of the webhook transaction and the
 * entity-to-DTO mapping. Pure code only, so every collaborator of PaymentsService can use it.
 */
import type { PaymentDto } from './dto/payment.dto';
import { PaymentStatus, type PaymentDocument } from './schemas/payment.schema';
import { StripeApiError } from './stripe-gateway';

/** MongoDB's duplicate key error code (a unique index was hit). */
export const DUPLICATE_KEY = 11000;

/** Payments that can still be paid: a new attempt, or one the user may retry. */
export const OPEN: readonly PaymentStatus[] = [
  PaymentStatus.RequiresPayment,
  PaymentStatus.Failed,
];

/** Thrown inside a webhook transaction when the event id is already recorded (a replay). */
export class EventReplay extends Error {}

/** Stripe failures a later attempt can get past (outage, rate limit, 5xx). */
export function isRetryable(e: StripeApiError): boolean {
  return (
    e.code === 'network_error' || e.httpStatus === 429 || e.httpStatus >= 500
  );
}

/** True for a Mongo duplicate-key error (the loser of a unique-index race). */
export function isDuplicateKey(e: unknown): boolean {
  return (e as { code?: number }).code === DUPLICATE_KEY;
}

/** The second argument of a logger.error call for a caught value: its stack, or its text. */
export function errorStack(e: unknown): string | undefined {
  return e instanceof Error ? e.stack : String(e);
}

/** The payment as the API returns it; `clientSecret` only when the caller may still pay it. */
export function toDto(
  p: PaymentDocument,
  reference: string | null,
  clientSecret?: string,
): PaymentDto {
  return {
    id: p.id,
    bookingType: p.bookingType,
    bookingId: p.bookingId.toHexString(),
    status: p.status,
    amountMinor: p.amountMinor,
    currency: p.currency,
    attempts: p.attempts,
    lastError: p.lastError ?? null,
    holdExpiresAt: p.holdEndsAt,
    paymentIntentId: p.stripePaymentIntentId,
    reference,
    ...(clientSecret !== undefined && { clientSecret }),
    createdAt: p.createdAt,
  };
}
