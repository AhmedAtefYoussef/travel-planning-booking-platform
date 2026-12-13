/**
 * Applies a captured payment (payment_intent.succeeded, PAY-01 / ADR-0003): the payment becomes SUCCEEDED
 * and the booking is confirmed, or, when it can no longer be (hold expired, booking released, provider
 * deactivated), a full refund is recorded in the same transaction and requested after commit.
 * A plain class built by PaymentsService (not a Nest provider) so the service keeps its constructor.
 */
import { Logger } from '@nestjs/common';
import { ClientSession, Model, Types } from 'mongoose';
import { type BookingType, type PayableBooking } from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { isReferenceCollision } from '../../common/utils/booking-reference';
import { Payment, PaymentStatus } from './schemas/payment.schema';
import type { PaymentDocument } from './schemas/payment.schema';
import type { RefundsServiceImpl } from './refunds.service';
import { assertSameAmount } from './stripe-event';
import type { StripeWebhookEvent } from './stripe-gateway';

/** How often a booking-reference collision (which aborts the transaction) is retried. */
const CONFIRM_ATTEMPTS = 3;

/** A paid booking that can no longer be confirmed is refunded in full (ADR-0003). */
const REFUNDABLE_CODES: readonly string[] = [
  ErrorCode.HOLD_EXPIRED,
  ErrorCode.INVALID_STATE_TRANSITION,
  ErrorCode.NOT_FOUND,
];

/** Records the event id and runs `work` in one transaction; a recorded id means a replay. */
export type InTransaction = <T>(
  event: StripeWebhookEvent,
  work: (session: ClientSession) => Promise<T>,
) => Promise<T>;

/** The parts of PaymentsService the settler borrows; each is read at call time. */
export interface CaptureSettlerDeps {
  payments: Model<Payment>;
  refunds: Pick<RefundsServiceImpl, 'recordLateRefund' | 'sendLateRefund'>;
  logger: Logger;
  inTransaction: InTransaction;
  payable: (type: BookingType) => PayableBooking;
  hasInactiveProvider: (payment: PaymentDocument) => Promise<boolean>;
}

export class CaptureSettler {
  constructor(private readonly deps: CaptureSettlerDeps) {}

  /**
   * Also used by the cancel job when Stripe reports a capture before the webhook arrived. The id of the
   * event is recorded in the transaction, so a redelivery throws EventReplay before anything changes.
   */
  async settle(event: StripeWebhookEvent): Promise<void> {
    // PAY-01: the booking is confirmed when the payment succeeded inside the hold, however late this
    // event is processed. The signature is verified, so Stripe's `created` (seconds) is trusted.
    const paidAt =
      typeof event.created === 'number'
        ? new Date(event.created * 1000)
        : undefined;
    const refundFor = await this.confirmWithRetry(event, paidAt);
    // After commit (never inside the transaction); the refund job re-sends it if Stripe is down.
    if (refundFor) await this.deps.refunds.sendLateRefund(refundFor);
  }

  /** Runs the transaction; a booking reference collision aborts it and withTransaction does not retry it. */
  private async confirmWithRetry(
    event: StripeWebhookEvent,
    paidAt: Date | undefined,
  ): Promise<Types.ObjectId | null> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.deps.inTransaction(event, (session) =>
          this.applyCapture(event, paidAt, session),
        );
      } catch (e) {
        if (!isReferenceCollision(e) || attempt === CONFIRM_ATTEMPTS) throw e;
      }
    }
  }

  /** One transaction: returns the payment to refund after commit, or null when the booking is confirmed. */
  private async applyCapture(
    event: StripeWebhookEvent,
    paidAt: Date | undefined,
    session: ClientSession,
  ): Promise<Types.ObjectId | null> {
    const intentId = event.data.object.id!;
    const payment = await this.deps.payments
      .findOne({ stripePaymentIntentId: intentId })
      .session(session)
      .exec();
    if (!payment) return this.unrecorded(event, intentId);
    // Amount and currency verification: the captured money must be what we asked for.
    assertSameAmount(event, payment);
    await this.markSucceeded(payment, paidAt, session);
    // ACC-15: a provider deactivated after the hold was made must not get a booking confirmed.
    if (await this.deps.hasInactiveProvider(payment)) {
      this.deps.logger.warn(
        `Payment ${payment.id}: its provider was deactivated; refunding instead of confirming`,
      );
      await this.deps.refunds.recordLateRefund(payment, session);
      return payment._id;
    }
    return this.confirmOrRefund(payment, paidAt, session);
  }

  /** An event for a PaymentIntent we have no payment for: ours (names a booking) is an error, else ignored. */
  private unrecorded(event: StripeWebhookEvent, intentId: string): null {
    const bookingId = event.data.object.metadata?.bookingId;
    if (bookingId) {
      // Ours (it names a booking) but unrecorded: never acknowledge money we can't account for.
      throw new Error(
        `PaymentIntent ${intentId} of booking ${bookingId} has no payment record`,
      );
    }
    this.deps.logger.warn(
      `Stripe event ${event.id}: PaymentIntent ${intentId} is not one of ours; ignored`,
    );
    return null;
  }

  /** PENDING/FAILED/CANCELED -> SUCCEEDED (a payment already SUCCEEDED is left as it is). */
  private async markSucceeded(
    payment: PaymentDocument,
    paidAt: Date | undefined,
    session: ClientSession,
  ): Promise<void> {
    if (payment.status === PaymentStatus.Succeeded) return;
    if (payment.status === PaymentStatus.Canceled) {
      this.deps.logger.warn(
        `Payment ${payment.id} was CANCELED but Stripe captured it`,
      );
    }
    await this.deps.payments
      .updateOne(
        { _id: payment._id },
        {
          $set: {
            status: PaymentStatus.Succeeded,
            paidAt: paidAt ?? new Date(),
          },
          $unset: { lastError: 1 },
        },
        { session },
      )
      .exec();
  }

  /** Confirms the booking, or records the full refund when its state no longer allows confirming. */
  private async confirmOrRefund(
    payment: PaymentDocument,
    paidAt: Date | undefined,
    session: ClientSession,
  ): Promise<Types.ObjectId | null> {
    try {
      await this.deps
        .payable(payment.bookingType)
        .markConfirmed(
          payment.bookingId.toHexString(),
          { paymentId: payment.id, paidAt },
          session,
        );
      return null;
    } catch (e) {
      if (!(e instanceof AppException) || !REFUNDABLE_CODES.includes(e.code)) {
        throw e;
      }
      await this.deps.refunds.recordLateRefund(payment, session);
      return payment._id;
    }
  }
}
