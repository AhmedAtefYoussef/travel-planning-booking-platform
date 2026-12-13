/**
 * Cancels the PaymentIntents of holds that expired or were released early (PAY-01, FLT-06, ACC-15), so they
 * can no longer be paid; a capture Stripe already made is handed to the succeeded-event handler.
 * A plain class built by PaymentsService (not a Nest provider) so the service keeps its constructor.
 */
import { Logger } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import type { BookingType } from '../../common/contracts';
import { EventReplay, errorStack, isRetryable, OPEN } from './payment-support';
import {
  Payment,
  PaymentStatus,
  type PaymentDocument,
} from './schemas/payment.schema';
import { reconcileEvent } from './stripe-event';
import {
  StripeApiError,
  type IntentStatus,
  type StripeGateway,
  type StripeWebhookEvent,
} from './stripe-gateway';

/** The jobs' batch size. */
export const JOB_BATCH = 100;
/** Cancel-job backoff for a payment it could not settle: 1, 2, 4 ... minutes, at most an hour. */
const MAX_BACKOFF_MS = 60 * 60_000;

/** What Stripe says about an intent we tried to cancel; `missing` = Stripe no longer has it. */
interface IntentCheck {
  status: IntentStatus | 'missing';
  paidAt?: Date;
}

export interface ExpiredIntentCleanerDeps {
  payments: Model<Payment>;
  stripe: StripeGateway;
  logger: Logger;
  /** Applies a capture as the succeeded webhook would; read per call. */
  onSucceeded: (event: StripeWebhookEvent) => Promise<void>;
}

export class ExpiredIntentCleaner {
  constructor(private readonly deps: ExpiredIntentCleanerDeps) {}

  /**
   * PAY-01: when the hold has expired, its PaymentIntent is cancelled so it can no longer be paid.
   * - A capture Stripe already made is applied as the succeeded webhook would (the booking can't be
   *   confirmed any more, so it is refunded).
   * - A PaymentIntent Stripe no longer has is closed.
   * - Anything else unsettled is checked again later with a growing delay, so it never blocks the batch.
   * Returns how many payments it closed.
   */
  async cancelExpired(now: Date): Promise<number> {
    const due = await this.deps.payments
      .find({
        status: { $in: OPEN },
        holdEndsAt: { $lte: now },
        $or: [{ nextCheckAt: null }, { nextCheckAt: { $lte: now } }],
      })
      .sort({ holdEndsAt: 1 })
      .limit(JOB_BATCH)
      .exec();
    let cancelled = 0;
    for (const payment of due) {
      try {
        cancelled += await this.settleExpired(payment, now);
      } catch (e) {
        if (e instanceof EventReplay) continue;
        this.logExpiryFailure(payment, e);
        await this.backOff(
          payment,
          now,
          e instanceof Error ? e.message : String(e),
        );
      }
    }
    return cancelled;
  }

  /** One expired payment; returns 1 when this call closed it. */
  private async settleExpired(
    payment: PaymentDocument,
    now: Date,
  ): Promise<number> {
    const { status, paidAt } = await this.cancelOrInspect(payment);
    if (status === 'canceled' || status === 'missing') {
      const closed = await this.close(payment);
      if (status === 'missing') {
        this.deps.logger.error(
          `Payment ${payment.id}: Stripe has no PaymentIntent ${payment.stripePaymentIntentId}; closed`,
        );
      }
      return closed;
    }
    if (status === 'succeeded') {
      await this.deps.onSucceeded(reconcileEvent(payment, paidAt));
    } else {
      await this.backOff(payment, now, `Stripe reports ${status}`);
    }
    return 0;
  }

  /** Marks an open payment CANCELED (conditional on still being open); returns 1 when it changed. */
  private async close(payment: PaymentDocument): Promise<number> {
    const res = await this.deps.payments
      .updateOne(
        { _id: payment._id, status: { $in: OPEN } },
        { $set: { status: PaymentStatus.Canceled } },
      )
      .exec();
    return res.modifiedCount;
  }

  private logExpiryFailure(payment: PaymentDocument, e: unknown): void {
    if (e instanceof StripeApiError && !isRetryable(e)) {
      // A retry cannot fix this (e.g. a revoked key): the intent stays payable until someone acts.
      this.deps.logger.error(
        `Payment ${payment.id}: Stripe refused to cancel PaymentIntent ${payment.stripePaymentIntentId} (${e.httpStatus} ${e.code ?? ''}): ${e.message}`,
      );
    } else if (!(e instanceof StripeApiError)) {
      // Our own failure (e.g. a capture that could not be applied): money may be taken, so be loud.
      this.deps.logger.error(
        `Payment ${payment.id} (PaymentIntent ${payment.stripePaymentIntentId}, ${payment.bookingType} booking ${payment.bookingId?.toHexString()}): settling the expired hold failed`,
        errorStack(e),
      );
    }
  }

  /** Cancels at Stripe; when it is already settled there, reads the intent to learn whether it succeeded. */
  private async cancelOrInspect(
    payment: PaymentDocument,
  ): Promise<IntentCheck> {
    try {
      return {
        status: (
          await this.deps.stripe.cancelPaymentIntent(
            payment.stripePaymentIntentId,
          )
        ).status,
      };
    } catch (e) {
      if (!(e instanceof StripeApiError)) throw e;
      if (e.code === 'resource_missing') return { status: 'missing' };
      if (e.code !== 'payment_intent_unexpected_state') throw e;
      // Already settled (PAY-01: a payment inside the hold must be confirmed, not expired): the
      // retrieve says whether it succeeded and when.
      const intent = await this.deps.stripe.retrievePaymentIntent(
        payment.stripePaymentIntentId,
      );
      return { status: intent.status, paidAt: intent.succeededAt };
    }
  }

  /** Checks the payment again later: 1, 2, 4 ... minutes, at most an hour. */
  private async backOff(
    payment: PaymentDocument,
    now: Date,
    why: string,
  ): Promise<void> {
    const delay = Math.min(60_000 * 2 ** payment.checkAttempts, MAX_BACKOFF_MS);
    this.deps.logger.warn(
      `Payment ${payment.id}: hold expired but its PaymentIntent is not settled (${why}); checked again in ${delay / 60_000} min`,
    );
    await this.deps.payments
      .updateOne(
        { _id: payment._id },
        {
          $set: { nextCheckAt: new Date(now.getTime() + delay) },
          $inc: { checkAttempts: 1 },
        },
      )
      .exec();
  }

  /**
   * PAY-01: cancels the open PaymentIntent of a hold that was released early (FLT-06 airline
   * cancellation, ACC-15 deactivation), so Stripe Elements can no longer charge it. Idempotent (no open
   * payment: nothing to do) and failure-tolerant: a failure is logged, never thrown, and the expiry job
   * stays the safety net. A capture Stripe already made is applied as the succeeded webhook would, which
   * refunds it because the booking is no longer Pending Payment.
   */
  async cancelOpenForBooking(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<void> {
    try {
      if (!Types.ObjectId.isValid(bookingId)) return;
      const open = await this.deps.payments
        .find({
          bookingType,
          bookingId: new Types.ObjectId(bookingId),
          status: { $in: OPEN },
        })
        .exec();
      for (const payment of open) await this.releaseHold(payment);
    } catch (e) {
      this.deps.logger.error(
        `Could not cancel the PaymentIntent of released ${bookingType} hold ${bookingId}; the expiry job will retry`,
        errorStack(e),
      );
    }
  }

  private async releaseHold(payment: PaymentDocument): Promise<void> {
    const { status, paidAt } = await this.cancelOrInspect(payment);
    if (status === 'canceled' || status === 'missing') {
      await this.close(payment);
    } else if (status === 'succeeded') {
      await this.deps
        .onSucceeded(reconcileEvent(payment, paidAt))
        .catch((e: unknown) => {
          if (!(e instanceof EventReplay)) throw e;
        });
    } else {
      this.deps.logger.warn(
        `Payment ${payment.id}: PaymentIntent ${payment.stripePaymentIntentId} is ${status} after its hold was released; the expiry job will check it`,
      );
    }
  }
}
