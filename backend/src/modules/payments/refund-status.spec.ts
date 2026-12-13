import { RefundStatus } from '../../common/contracts';
import {
  fromStripe,
  isLateFailure,
  isRefundTerminal,
  mayApply,
  refundBackoffMs,
  stripeFailureReason,
} from './refund-status';
import { StripeApiError } from './stripe-gateway';

describe('refund status rules (PAY-03)', () => {
  it.each([
    ['succeeded', RefundStatus.Refunded],
    ['failed', RefundStatus.Failed],
    ['canceled', RefundStatus.Failed],
    ['pending', RefundStatus.Pending],
    ['requires_action', RefundStatus.Pending],
    ['toString', RefundStatus.Pending],
    [undefined, RefundStatus.Pending],
  ])('maps Stripe status %s to %s', (stripe, ours) => {
    expect(fromStripe(stripe)).toBe(ours);
  });

  it('treats only charge-level refusals as terminal', () => {
    expect(
      isRefundTerminal(new StripeApiError('x', 400, 'charge_already_refunded')),
    ).toBe(true);
    expect(isRefundTerminal(new StripeApiError('x', 401, 'api_key'))).toBe(
      false,
    );
    expect(isRefundTerminal(new StripeApiError('x', 500, null))).toBe(false);
  });

  it('backs off 1, 2, 4 ... minutes, at most an hour', () => {
    expect(refundBackoffMs(undefined)).toBe(60_000);
    expect(refundBackoffMs(2)).toBe(240_000);
    expect(refundBackoffMs(30)).toBe(3_600_000);
  });

  it('keeps only Stripe failure codes', () => {
    expect(stripeFailureReason('lost_or_stolen_card')).toBe(
      'stripe:lost_or_stolen_card',
    );
    expect(stripeFailureReason(null)).toBe('stripe:unknown');
  });

  it('allows REFUNDED -> FAILED only for a verified failure event', () => {
    const { Refunded, Failed } = RefundStatus;
    expect(isLateFailure(Refunded, Failed, 'refund.failed', undefined)).toBe(
      true,
    );
    expect(isLateFailure(Refunded, Failed, 'refund.updated', 'failed')).toBe(
      true,
    );
    expect(isLateFailure(Refunded, Failed, 'refund.updated', 'canceled')).toBe(
      false,
    );
    expect(
      isLateFailure(RefundStatus.Pending, Failed, 'refund.failed', ''),
    ).toBe(false);
  });

  it('ignores a stale event on a settled refund', () => {
    const { Refunded, Failed, Pending } = RefundStatus;
    expect(mayApply(Pending, Failed, false)).toBe(true);
    expect(mayApply(Failed, Refunded, false)).toBe(false);
    expect(mayApply(Refunded, Refunded, false)).toBe(true);
    expect(mayApply(Refunded, Failed, true)).toBe(true);
  });
});
