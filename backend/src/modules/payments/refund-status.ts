/**
 * Pure refund-status rules (PAY-03, ADR-0003): which refund events the webhook applies, how Stripe's refund
 * status maps to ours, which Stripe refusals are final, when a settled refund may still be overturned, and
 * the back-off of a refund Stripe did not take.
 */
import { RefundStatus } from '../../common/contracts';
import type { StripeApiError } from './stripe-gateway';

/** The refund events the webhook applies (PAY-03). */
export const REFUND_EVENTS: readonly string[] = [
  'refund.created',
  'refund.updated',
  'refund.failed',
];

/**
 * Refund refusals that are about this charge, not our setup: sending the refund again can never succeed.
 * Anything else (a revoked key, missing permissions, an outage) leaves the refund PENDING for the job.
 */
const TERMINAL_REFUND_CODES = new Set([
  'charge_already_refunded',
  'charge_disputed',
  'charge_expired_for_capture',
]);

/** Back-off for a refund Stripe did not take: 1, 2, 4 ... minutes, at most an hour. */
const MAX_BACKOFF_MS = 60 * 60_000;

/** Stripe refund status -> ours. Pending, requires_action (and anything new) are absent: they stay PENDING. */
const STATUS_FROM_STRIPE: Readonly<Record<string, RefundStatus>> = {
  succeeded: RefundStatus.Refunded,
  failed: RefundStatus.Failed,
  canceled: RefundStatus.Failed,
};

/** Stripe refund status -> ours; pending and requires_action (and anything new) stay PENDING. */
export function fromStripe(status: string | undefined): RefundStatus {
  return (
    (status !== undefined && Object.hasOwn(STATUS_FROM_STRIPE, status)
      ? STATUS_FROM_STRIPE[status]
      : undefined) ?? RefundStatus.Pending
  );
}

/** A refusal about the charge itself: the refund can never be sent this way. */
export function isRefundTerminal(e: StripeApiError): boolean {
  return e.code !== null && TERMINAL_REFUND_CODES.has(e.code);
}

/** Milliseconds before sending a refund again: 1, 2, 4 ... minutes, at most an hour. */
export function refundBackoffMs(sendAttempts: number | undefined): number {
  return Math.min(60_000 * 2 ** (sendAttempts ?? 0), MAX_BACKOFF_MS);
}

/** Our failure reason for a Stripe failure: Stripe's code only, its text is never repeated (ADR-0003). */
export function stripeFailureReason(code: string | null | undefined): string {
  return `stripe:${code ?? 'unknown'}`;
}

/**
 * The one extra transition (PAY-03): Stripe can fail a refund it reported as succeeded (e.g. the card was
 * closed), and then the money did not reach the customer. Only a verified refund.failed, or a
 * refund.updated that says `failed`, may move REFUNDED -> FAILED.
 */
export function isLateFailure(
  current: RefundStatus,
  next: RefundStatus,
  eventType: string,
  stripeStatus: string | undefined,
): boolean {
  return (
    next === RefundStatus.Failed &&
    current === RefundStatus.Refunded &&
    (eventType === 'refund.failed' ||
      (eventType === 'refund.updated' && stripeStatus === 'failed'))
  );
}

/** FAILED is final and nothing returns to PENDING: only a PENDING refund, a repeat or a late failure moves. */
export function mayApply(
  current: RefundStatus,
  next: RefundStatus,
  lateFailure: boolean,
): boolean {
  return current === RefundStatus.Pending || current === next || lateFailure;
}
