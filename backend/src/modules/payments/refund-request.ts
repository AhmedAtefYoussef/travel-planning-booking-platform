/**
 * Pure checks and builders around one refund (PAY-03, PAY-04, FLT-27, ADR-0003): validating a refund request
 * against the platform currency and the payment it draws on, and building the exact request sent to Stripe.
 */
import {
  BookingType,
  RefundReason,
  type RefundRequest,
} from '../../common/contracts';
import { PaymentStatus, type PaymentDocument } from './schemas/payment.schema';
import type { RefundDocument } from './schemas/refund.schema';
import type { StripeGateway } from './stripe-gateway';

/** A short name of the booking a refund is for, for error and log text. */
export function refundSubject(request: RefundRequest): string {
  return `${request.bookingType} booking ${request.bookingId}`;
}

/** PAY-04: the refund is in the platform currency, in whole (safe, non-negative) minor units. */
export function assertRefundAmount(
  request: RefundRequest,
  platformCurrency: string,
): void {
  const { quote } = request;
  const what = refundSubject(request);
  if (quote.currency !== platformCurrency) {
    throw new Error(
      `PAY-04: the refund for ${what} is in ${quote.currency}, not the platform currency ${platformCurrency}`,
    );
  }
  if (!Number.isSafeInteger(quote.amountMinor) || quote.amountMinor < 0) {
    throw new Error(
      `The refund for ${what} must be whole minor units, got ${quote.amountMinor}`,
    );
  }
}

/**
 * The refund must name the succeeded payment of its own booking, and not exceed what was paid. FLT-27: the
 * fare refund of a flight change sits in the change's slot but is paid back to the parent booking's payment.
 */
export function assertPaymentCovers(
  request: RefundRequest,
  payment: PaymentDocument | null,
): asserts payment is PaymentDocument {
  const what = refundSubject(request);
  const owner = request.parentBookingId
    ? { type: BookingType.Flight, id: request.parentBookingId }
    : { type: request.bookingType, id: request.bookingId };
  if (
    !payment ||
    payment.bookingType !== owner.type ||
    payment.bookingId.toHexString() !== owner.id ||
    payment.status !== PaymentStatus.Succeeded
  ) {
    throw new Error(
      `The refund for ${what} names payment ${request.paymentId}, which is not this booking's succeeded payment`,
    );
  }
  if (request.quote.amountMinor > payment.amountMinor) {
    throw new Error(
      `The refund for ${what} (${request.quote.amountMinor}) exceeds the ${payment.amountMinor} paid`,
    );
  }
}

/** The idempotency key of a refund request: PAY-01's `late-refund:<paymentId>` is kept unchanged. */
function idempotencyKey(
  late: boolean,
  paymentId: string,
  refundId: string,
): string {
  return late ? `late-refund:${paymentId}` : `refund:${refundId}`;
}

/**
 * The Stripe Refunds API request for one refund. A late refund (HOLD_EXPIRED) keeps PAY-01's exact request
 * (whole payment, key and metadata), so a refund already in flight at Stripe under `late-refund:<paymentId>`
 * is never answered with idempotency_error. Any other refund names its amount (minor units)
 * currencies need no conversion) and is keyed by its own id.
 */
export function stripeRefundRequest(
  refund: RefundDocument,
  payment: PaymentDocument,
): Parameters<StripeGateway['createRefund']>[0] {
  const late = refund.reason === RefundReason.HoldExpired;
  const refundId = refund.id;
  const paymentId = payment.id;
  return {
    paymentIntentId: payment.stripePaymentIntentId,
    // A late refund is the whole payment (Stripe's default), as it was first requested.
    ...(late ? {} : { amountMinor: refund.amountMinor }),
    metadata: late
      ? { paymentId, reason: refund.reason }
      : { refundId, paymentId, reason: refund.reason },
    idempotencyKey: idempotencyKey(late, paymentId, refundId),
  };
}
