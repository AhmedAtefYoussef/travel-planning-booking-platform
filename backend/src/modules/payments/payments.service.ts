import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { assertOwner, isOwner } from '../../common/auth/access';
import { AuthUser, Role } from '../../common/auth/auth.types';
import { ProviderType } from '../../common/auth/auth.types';
import {
  AIRLINE_STATUS,
  assertPayable,
  BOOKING_PROVIDERS,
  BookingType,
  FLIGHT_PAYABLE_BOOKING,
  HOTEL_PAYABLE_BOOKING,
  HOTEL_STATUS,
  type BookingProviders,
  type PayableBooking,
  type PaymentIntents,
  type ProviderStatus,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { isReferenceCollision } from '../../common/utils/booking-reference';
import type { EnvironmentVariables } from '../../config/env.validation';
import type { CreatePaymentDto, PaymentDto } from './dto/payment.dto';
import {
  Payment,
  PaymentStatus,
  type PaymentDocument,
} from './schemas/payment.schema';
import { REFUND_EVENTS, RefundsServiceImpl } from './refunds.service';
import { StripeEvent } from './schemas/stripe-event.schema';
import {
  STRIPE_GATEWAY,
  StripeApiError,
  type IntentStatus,
  type PaymentIntentInfo,
  type StripeGateway,
  type StripeWebhookEvent,
} from './stripe-gateway';
import { StripeKeyCheckService } from './stripe-key-check.service';
import { verifyStripeSignature } from './stripe-signature';
import { runInTransaction } from '../../common/utils/transaction';

const DUPLICATE_KEY = 11000;
const CONFIRM_ATTEMPTS = 3;
const MAX_ERROR_LENGTH = 500;
/** The jobs' batch size. */
export const JOB_BATCH = 100;
/** Cancel-job backoff for a payment it could not settle: 1, 2, 4 ... minutes, at most an hour. */
const MAX_BACKOFF_MS = 60 * 60_000;

const OPEN = [PaymentStatus.RequiresPayment, PaymentStatus.Failed];

/** Stripe's answer to a request whose idempotency key another request is still using. */
const KEY_IN_USE = 'idempotency_key_in_use';

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** One answer for an unknown id and for someone else's payment, so a stranger learns nothing (ACC-11). */
const PAYMENT_NOT_FOUND = 'Payment not found';

/** A paid booking that can no longer be confirmed is refunded in full (ADR-0003). */
const REFUNDABLE_CODES: readonly string[] = [
  ErrorCode.HOLD_EXPIRED,
  ErrorCode.INVALID_STATE_TRANSITION,
  ErrorCode.NOT_FOUND,
];

/** Thrown inside a webhook transaction when the event id is already recorded (a replay). */
class EventReplay extends Error {}

/**
 * PAY-01 (ADR-0003): pay a Pending Payment booking within its hold with a Stripe PaymentIntent (card
 * details go from Stripe Elements straight to Stripe), confirm ONLY from a signature-verified webhook,
 * let the user retry after a failure until the hold expires, and cancel the PaymentIntent when it does.
 * A payment that Stripe captures when the booking can no longer be confirmed is refunded in full. Refunds
 * themselves (recording, the Stripe outbox and refund.* events) belong to RefundsServiceImpl (PAY-03).
 */
@Injectable()
export class PaymentsService implements PaymentIntents {
  private readonly logger = new Logger(PaymentsService.name);
  /** Waits (ms) between looks for the payment a concurrent request is creating; bounded, ~1.5 s in all. */
  private readonly keyInUseWaitsMs: readonly number[] = [100, 200, 400, 800];

  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(StripeEvent.name) private readonly events: Model<StripeEvent>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(STRIPE_GATEWAY) private readonly stripe: StripeGateway,
    @Inject(FLIGHT_PAYABLE_BOOKING) private readonly flights: PayableBooking,
    @Inject(HOTEL_PAYABLE_BOOKING) private readonly hotels: PayableBooking,
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly refunds: RefundsServiceImpl,
    @Inject(BOOKING_PROVIDERS) private readonly providers: BookingProviders,
    @Inject(AIRLINE_STATUS) private readonly airlines: ProviderStatus,
    @Inject(HOTEL_STATUS) private readonly hotelStatus: ProviderStatus,
    private readonly keyCheck: StripeKeyCheckService,
  ) {}

  /** The publishable key the browser must use with the client secret (PAY-01), when configured. */
  private publishableKey(): string | undefined {
    return (
      this.config.get('STRIPE_PUBLISHABLE_KEY', { infer: true }) || undefined
    );
  }

  /** The DTO of a payable payment: client secret and the publishable key of the same Stripe account. */
  private payableDto(
    payment: PaymentDocument,
    reference: string | null,
    clientSecret: string,
  ): PaymentDto {
    return toDto(payment, reference, clientSecret, this.publishableKey());
  }

  /* ------------------------------------- user endpoints ------------------------------------- */

  /**
   * Starts (or resumes) paying for a booking: the payment gate first (hold, status, PAY-02 acceptance,
   * PAY-04 currency), then a PaymentIntent for its server-side total. An open payment is returned as it
   * is. Otherwise a new PaymentIntent is created under an idempotency key that includes the booking's
   * payment count, so concurrent clicks share one PaymentIntent, while a booking whose earlier
   * PaymentIntent was cancelled (hold still valid) gets a fresh one.
   */
  async create(
    user: AuthUser,
    dto: CreatePaymentDto,
    now: Date = new Date(),
  ): Promise<PaymentDto> {
    // Rebuilt from constants, so no request value reaches a query unchecked (CodeQL js/sql-injection).
    const bookingType =
      dto.bookingType === BookingType.Flight
        ? BookingType.Flight
        : BookingType.Hotel;
    const bookingId = new Types.ObjectId(dto.bookingId).toHexString();
    const booking = await this.payable(bookingType).getPayable(
      bookingId,
      user.id,
    );
    assertPayable(booking, { now, platformCurrency: this.platformCurrency() });
    await this.assertProviderActive(bookingType, bookingId);
    this.keyCheck.assertConfigured();
    const forBooking = {
      bookingType,
      bookingId: new Types.ObjectId(bookingId),
    };
    const existing = await this.payments
      .findOne({ ...forBooking, status: { $in: OPEN } })
      .exec();
    if (existing) {
      return this.view(existing, booking.reference, true, now, true);
    }

    // Only CLOSED payments count: concurrent first clicks see 0 and share one key (one PaymentIntent),
    // while a booking whose last PaymentIntent was cancelled gets a new key.
    const generation = await this.payments
      .countDocuments({ ...forBooking, status: { $nin: OPEN } })
      .exec();
    const createIntent = (): Promise<PaymentIntentInfo | null> =>
      this.gateway(
        `creating a PaymentIntent for ${bookingType} booking ${bookingId}`,
        async () => {
          try {
            return await this.stripe.createPaymentIntent({
              amountMinor: booking.amountMinor,
              currency: booking.currency,
              metadata: { bookingType, bookingId, userId: user.id },
              idempotencyKey: `checkout:${bookingType}:${bookingId}:${generation}`,
            });
          } catch (e) {
            // A concurrent request holds this key right now: not an outage, see below.
            if (e instanceof StripeApiError && e.code === KEY_IN_USE) {
              return null;
            }
            throw e;
          }
        },
      );
    let intent = await createIntent();
    // Stripe answers `idempotency_key_in_use` while another request is still creating the SAME
    // PaymentIntent. That request will store the payment, so wait briefly (bounded) and hand back its
    // open payment; never a 503, which would claim Stripe is down.
    for (const wait of this.keyInUseWaitsMs) {
      if (intent) break;
      await sleep(wait);
      const open = await this.payments
        .findOne({ ...forBooking, status: { $in: OPEN } })
        .exec();
      if (open) return this.view(open, booking.reference, true, now, true);
      intent = await createIntent();
    }
    if (!intent) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.PAYMENT_IN_PROGRESS,
        'A payment for this booking is being created by another request. Try again in a moment',
      );
    }
    try {
      const [created] = await this.payments.create([
        {
          ...forBooking,
          userId: new Types.ObjectId(user.id),
          stripePaymentIntentId: intent.id,
          amountMinor: booking.amountMinor,
          currency: booking.currency,
          status: PaymentStatus.RequiresPayment,
          holdEndsAt: booking.holdExpiresAt,
          attemptStartedAt: now,
        },
      ]);
      return this.payableDto(created, booking.reference, intent.clientSecret);
    } catch (e) {
      if ((e as { code?: number }).code === DUPLICATE_KEY) {
        // A concurrent request stored the same PaymentIntent first: return that payment if still open.
        const winner = await this.payments
          .findOne({ stripePaymentIntentId: intent.id })
          .exec();
        if (winner && OPEN.includes(winner.status)) {
          return this.payableDto(
            winner,
            booking.reference,
            intent.clientSecret,
          );
        }
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.CONFLICT,
          'This payment changed while it was being created. Try again',
        );
      }
      // Leave the PaymentIntent alone: its client secret never left this server, so nobody can pay it,
      // and the next attempt asks Stripe with the same key and gets this very intent back to record.
      // Cancelling it here would make that replay hand back a cancelled intent stored as payable.
      throw e;
    }
  }

  /**
   * After a failed attempt the same PaymentIntent is confirmed again, until the hold expires. If Stripe
   * cancelled it meanwhile (hold still valid), the payment is closed and a new one is started.
   */
  async retry(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<PaymentDto> {
    const payment = await this.load(user, id, false);
    const booking = await this.payable(payment.bookingType).getPayable(
      payment.bookingId.toHexString(),
      user.id,
    );
    assertPayable(booking, { now, platformCurrency: this.platformCurrency() });
    await this.assertProviderActive(
      payment.bookingType,
      payment.bookingId.toHexString(),
    );
    this.keyCheck.assertConfigured();
    if (payment.status === PaymentStatus.RequiresPayment) {
      return this.view(payment, booking.reference, true, now, true);
    }
    if (payment.status !== PaymentStatus.Failed) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        `This payment is ${payment.status} and cannot be retried`,
      );
    }
    const intent = await this.gateway(`retrying payment ${id}`, async () => {
      try {
        return await this.stripe.retrievePaymentIntent(
          payment.stripePaymentIntentId,
        );
      } catch (e) {
        // Stripe no longer has it: start over like a cancelled one.
        if (e instanceof StripeApiError && e.code === 'resource_missing') {
          return null;
        }
        throw e;
      }
    });
    if (intent?.status === 'succeeded') {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        'Stripe already took this payment; the booking is being confirmed',
      );
    }
    if (intent === null || intent.status === 'canceled') {
      await this.payments
        .updateOne(
          { _id: payment._id, status: PaymentStatus.Failed },
          { $set: { status: PaymentStatus.Canceled } },
        )
        .exec();
      return this.create(
        user,
        {
          bookingType: payment.bookingType,
          bookingId: payment.bookingId.toHexString(),
        },
        now,
      );
    }
    const updated = await this.payments
      .findOneAndUpdate(
        { _id: payment._id, status: PaymentStatus.Failed },
        {
          $set: {
            status: PaymentStatus.RequiresPayment,
            attemptStartedAt: now,
          },
          $unset: { lastError: 1 },
          $inc: { attempts: 1 },
        },
        { returnDocument: 'after' },
      )
      .exec();
    // Another retry (or a webhook) moved it first: show where it is now.
    const current = updated ?? (await this.load(user, id, false));
    return this.payableDto(current, booking.reference, intent.clientSecret);
  }

  /** The owner sees their payment (with the client secret while it can still be paid); an admin sees any. */
  async findOne(
    user: AuthUser,
    id: string,
    now: Date = new Date(),
  ): Promise<PaymentDto> {
    const payment = await this.load(user, id, true);
    const owner = isOwner(user, payment.userId);
    let reference: string | null = null;
    try {
      reference = (
        await this.payable(payment.bookingType).getPayable(
          payment.bookingId.toHexString(),
          payment.userId.toHexString(),
        )
      ).reference;
    } catch (e) {
      if (!(e instanceof AppException) || e.code !== ErrorCode.NOT_FOUND)
        throw e;
      this.logger.warn(
        `Payment ${id}: its ${payment.bookingType} booking ${payment.bookingId.toHexString()} no longer exists`,
      );
    }
    return this.view(payment, reference, owner, now);
  }

  /* ------------------------------------- Stripe webhook ------------------------------------- */

  /**
   * ADR-0003. Verifies the signature against the raw body (400 otherwise), then applies the event in ONE
   * transaction with the insert of its id, so a replay is acknowledged and ignored, and any failure rolls
   * the id back and answers 5xx for Stripe to redeliver.
   */
  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
    now: Date = new Date(),
  ): Promise<void> {
    const secret = this.config.get('STRIPE_WEBHOOK_SECRET', { infer: true });
    if (!rawBody || !verifyStripeSignature(rawBody, signature, secret, now)) {
      // Visible on purpose: a wrong STRIPE_WEBHOOK_SECRET otherwise fails every confirmation silently.
      this.logger.warn(
        `Webhook refused: invalid Stripe signature (${signature ? 'header present' : 'header missing'}, ${rawBody ? 'body present' : 'no raw body'})`,
      );
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.BAD_REQUEST,
        'Invalid Stripe signature',
      );
    }
    const event = parseEvent(rawBody);
    try {
      switch (event.type) {
        case 'payment_intent.succeeded':
          return await this.onSucceeded(event);
        case 'payment_intent.payment_failed':
          return await this.onFailed(event);
        case 'payment_intent.canceled':
          return await this.inTransaction(event, async (session) => {
            await this.payments
              .updateOne(
                {
                  stripePaymentIntentId: event.data.object.id,
                  status: { $in: OPEN },
                },
                { $set: { status: PaymentStatus.Canceled } },
                { session },
              )
              .exec();
          });
        case 'refund.created':
        case 'refund.updated':
        case 'refund.failed':
          // PAY-03: settles a PENDING refund once; the event id is recorded in the same transaction.
          return await this.inTransaction(event, (session) =>
            this.refunds.applyRefundEvent(event, session),
          );
        default:
          return await this.inTransaction(event, () => Promise.resolve());
      }
    } catch (e) {
      if (e instanceof EventReplay) return;
      this.logger.error(
        `Stripe event ${event.id} (${event.type}) failed; Stripe will redeliver it`,
        e instanceof Error ? e.stack : String(e),
      );
      // Always a 5xx (never the 404/409 of a domain error), so Stripe keeps redelivering the event.
      throw e instanceof AppException
        ? new Error(
            `Stripe event ${event.id} could not be applied: ${e.message}`,
          )
        : e;
    }
  }

  /**
   * payment_intent.succeeded (also used by the cancel job when Stripe reports a capture before the
   * webhook arrived): the payment becomes SUCCEEDED and the booking is confirmed, or, when it can no
   * longer be, a full refund is recorded in the same transaction and requested after commit.
   */
  private async onSucceeded(event: StripeWebhookEvent): Promise<void> {
    const intentId = event.data.object.id!;
    // PAY-01: the booking is confirmed when the payment succeeded inside the hold, however late this
    // event is processed. The signature is verified, so Stripe's `created` (seconds) is trusted.
    const paidAt =
      typeof event.created === 'number'
        ? new Date(event.created * 1000)
        : undefined;
    let refundFor: Types.ObjectId | null = null;
    for (let attempt = 1; ; attempt++) {
      try {
        refundFor = await this.inTransaction(event, async (session) => {
          const payment = await this.payments
            .findOne({ stripePaymentIntentId: intentId })
            .session(session)
            .exec();
          if (!payment) {
            if (event.data.object.metadata?.bookingId) {
              // Ours (it names a booking) but unrecorded: never acknowledge money we can't account for.
              throw new Error(
                `PaymentIntent ${intentId} of booking ${event.data.object.metadata.bookingId} has no payment record`,
              );
            }
            this.logger.warn(
              `Stripe event ${event.id}: PaymentIntent ${intentId} is not one of ours; ignored`,
            );
            return null;
          }
          assertSameAmount(event, payment);
          if (payment.status !== PaymentStatus.Succeeded) {
            if (payment.status === PaymentStatus.Canceled) {
              this.logger.warn(
                `Payment ${payment.id} was CANCELED but Stripe captured it`,
              );
            }
            await this.payments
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
          // ACC-15: a provider deactivated after the hold was made must not get a booking confirmed.
          if (await this.hasInactiveProvider(payment)) {
            this.logger.warn(
              `Payment ${payment.id}: its provider was deactivated; refunding instead of confirming`,
            );
            await this.refunds.recordLateRefund(payment, session);
            return payment._id;
          }
          try {
            await this.payable(payment.bookingType).markConfirmed(
              payment.bookingId.toHexString(),
              { paymentId: payment.id, paidAt },
              session,
            );
            return null;
          } catch (e) {
            if (
              !(e instanceof AppException) ||
              !REFUNDABLE_CODES.includes(e.code)
            ) {
              throw e;
            }
            await this.refunds.recordLateRefund(payment, session);
            return payment._id;
          }
        });
        break;
      } catch (e) {
        // A booking reference collision aborts the transaction and withTransaction does not retry it.
        if (!isReferenceCollision(e) || attempt === CONFIRM_ATTEMPTS) throw e;
      }
    }
    // After commit (never inside the transaction); the refund job re-sends it if Stripe is down.
    if (refundFor) await this.refunds.sendLateRefund(refundFor);
  }

  /**
   * payment_failed for the current attempt: FAILED with Stripe's message, so the user can retry. An event
   * created before the current attempt started (Stripe does not guarantee order) is stale and ignored.
   */
  private async onFailed(event: StripeWebhookEvent): Promise<void> {
    const intentId = event.data.object.id!;
    const reason = (
      event.data.object.last_payment_error?.message ?? 'The payment failed'
    ).slice(0, MAX_ERROR_LENGTH);
    // Stripe's `created` is in whole seconds: any event from the attempt's second onwards counts.
    const createdBefore = new Date(
      (Math.floor(event.created ?? Date.now() / 1000) + 1) * 1000,
    );
    const failed = await this.inTransaction(event, (session) =>
      this.payments
        .findOneAndUpdate(
          {
            stripePaymentIntentId: intentId,
            status: { $in: OPEN },
            attemptStartedAt: { $lt: createdBefore },
          },
          { $set: { status: PaymentStatus.Failed, lastError: reason } },
          { returnDocument: 'after', session },
        )
        .exec(),
    );
    if (!failed) {
      this.logger.log(
        `Stripe event ${event.id}: payment_failed for ${intentId} is stale or not for an open payment; ignored`,
      );
      return;
    }
    // Informational only (the payments collection is the record); the booking stays Pending Payment.
    await this.payable(failed.bookingType)
      .markPaymentFailed(failed.bookingId.toHexString(), {
        paymentId: failed.id,
        reason,
      })
      .catch((e: unknown) =>
        this.logger.error(
          `Payment ${failed.id} failed but its booking could not be told`,
          e instanceof Error ? e.stack : String(e),
        ),
      );
  }

  /** Records the event id and applies `work` in one transaction; a recorded id means a replay. */
  private async inTransaction<T>(
    event: StripeWebhookEvent,
    work: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    return runInTransaction(this.connection, async (session) => {
      try {
        await this.events.create(
          [{ stripeEventId: event.id, type: event.type }],
          { session },
        );
      } catch (e) {
        if ((e as { code?: number }).code === DUPLICATE_KEY) {
          throw new EventReplay(event.id);
        }
        throw e;
      }
      return work(session);
    });
  }

  /* ------------------------------------- jobs ------------------------------------- */

  /**
   * PAY-01: when the hold has expired, its PaymentIntent is cancelled so it can no longer be paid.
   * - A capture Stripe already made is applied as the succeeded webhook would (the booking can't be
   *   confirmed any more, so it is refunded).
   * - A PaymentIntent Stripe no longer has is closed.
   * - Anything else unsettled is checked again later with a growing delay, so it never blocks the batch.
   */
  async cancelExpiredIntents(now: Date = new Date()): Promise<number> {
    const due = await this.payments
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
        const { status, paidAt } = await this.cancelOrInspect(payment);
        if (status === 'canceled' || status === 'missing') {
          const res = await this.payments
            .updateOne(
              { _id: payment._id, status: { $in: OPEN } },
              { $set: { status: PaymentStatus.Canceled } },
            )
            .exec();
          cancelled += res.modifiedCount;
          if (status === 'missing') {
            this.logger.error(
              `Payment ${payment.id}: Stripe has no PaymentIntent ${payment.stripePaymentIntentId}; closed`,
            );
          }
        } else if (status === 'succeeded') {
          await this.onSucceeded(reconcileEvent(payment, paidAt));
        } else {
          await this.backOff(payment, now, `Stripe reports ${status}`);
        }
      } catch (e) {
        if (e instanceof EventReplay) continue;
        if (e instanceof StripeApiError && !isRetryable(e)) {
          // A retry cannot fix this (e.g. a revoked key): the intent stays payable until someone acts.
          this.logger.error(
            `Payment ${payment.id}: Stripe refused to cancel PaymentIntent ${payment.stripePaymentIntentId} (${e.httpStatus} ${e.code ?? ''}): ${e.message}`,
          );
        } else if (!(e instanceof StripeApiError)) {
          // Our own failure (e.g. a capture that could not be applied): money may be taken, so be loud.
          this.logger.error(
            `Payment ${payment.id} (PaymentIntent ${payment.stripePaymentIntentId}, ${payment.bookingType} booking ${payment.bookingId?.toHexString()}): settling the expired hold failed`,
            e instanceof Error ? e.stack : String(e),
          );
        }
        await this.backOff(
          payment,
          now,
          e instanceof Error ? e.message : String(e),
        );
      }
    }
    return cancelled;
  }

  private async cancelOrInspect(
    payment: PaymentDocument,
  ): Promise<{ status: IntentStatus | 'missing'; paidAt?: Date }> {
    try {
      return {
        status: (
          await this.stripe.cancelPaymentIntent(payment.stripePaymentIntentId)
        ).status,
      };
    } catch (e) {
      if (!(e instanceof StripeApiError)) throw e;
      if (e.code === 'resource_missing') return { status: 'missing' };
      if (e.code !== 'payment_intent_unexpected_state') throw e;
      // Already settled (PAY-01: a payment inside the hold must be confirmed, not expired): the
      // retrieve says whether it succeeded and when.
      const intent = await this.stripe.retrievePaymentIntent(
        payment.stripePaymentIntentId,
      );
      return { status: intent.status, paidAt: intent.succeededAt };
    }
  }

  private async backOff(
    payment: PaymentDocument,
    now: Date,
    why: string,
  ): Promise<void> {
    const delay = Math.min(60_000 * 2 ** payment.checkAttempts, MAX_BACKOFF_MS);
    this.logger.warn(
      `Payment ${payment.id}: hold expired but its PaymentIntent is not settled (${why}); checked again in ${delay / 60_000} min`,
    );
    await this.payments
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
   * (`cancelExpiredIntents`) stays the safety net. A capture Stripe already made is applied as the
   * succeeded webhook would, which refunds it because the booking is no longer Pending Payment.
   */
  async cancelOpenIntentForBooking(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<void> {
    try {
      if (!Types.ObjectId.isValid(bookingId)) return;
      const open = await this.payments
        .find({
          bookingType,
          bookingId: new Types.ObjectId(bookingId),
          status: { $in: OPEN },
        })
        .exec();
      for (const payment of open) {
        const { status, paidAt } = await this.cancelOrInspect(payment);
        if (status === 'canceled' || status === 'missing') {
          await this.payments
            .updateOne(
              { _id: payment._id, status: { $in: OPEN } },
              { $set: { status: PaymentStatus.Canceled } },
            )
            .exec();
        } else if (status === 'succeeded') {
          await this.onSucceeded(reconcileEvent(payment, paidAt)).catch(
            (e: unknown) => {
              if (!(e instanceof EventReplay)) throw e;
            },
          );
        } else {
          this.logger.warn(
            `Payment ${payment.id}: PaymentIntent ${payment.stripePaymentIntentId} is ${status} after its hold was released; the expiry job will check it`,
          );
        }
      }
    } catch (e) {
      this.logger.error(
        `Could not cancel the PaymentIntent of released ${bookingType} hold ${bookingId}; the expiry job will retry`,
        e instanceof Error ? e.stack : String(e),
      );
    }
  }

  /** ACC-15: 409 when a provider behind the booking was deactivated after the hold was made. */
  private async assertProviderActive(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<void> {
    if (await this.providerInactive(bookingType, bookingId)) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.PROVIDER_INACTIVE,
        'The provider of this booking has been deactivated, so it can no longer be paid',
      );
    }
  }

  private hasInactiveProvider(payment: PaymentDocument): Promise<boolean> {
    return this.providerInactive(
      payment.bookingType,
      payment.bookingId.toHexString(),
    );
  }

  private async providerInactive(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<boolean> {
    const refs = await this.providers.providersOf(bookingType, bookingId);
    if (!refs || refs.providerIds.length === 0) return false;
    const store =
      refs.providerType === ProviderType.Airline
        ? this.airlines
        : this.hotelStatus;
    const states = await store.findMany(refs.providerIds);
    return states.some((state) => !state.isActive);
  }

  /* ------------------------------------- helpers ------------------------------------- */

  private payable(type: BookingType): PayableBooking {
    return type === BookingType.Flight ? this.flights : this.hotels;
  }

  private platformCurrency(): string {
    return this.config.get('PLATFORM_CURRENCY', { infer: true });
  }

  /** Owner (or, when `adminToo`, an admin); anyone else gets 404 (ACC-11, OWASP API1). */
  private async load(
    user: AuthUser,
    id: string,
    adminToo: boolean,
  ): Promise<PaymentDocument> {
    const payment = Types.ObjectId.isValid(id)
      ? await this.payments.findById(id).exec()
      : null;
    if (!payment) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        PAYMENT_NOT_FOUND,
      );
    }
    assertOwner(user, payment.userId, {
      bypassRoles: adminToo ? [Role.Admin] : [],
      notFound: true,
      notFoundMessage: PAYMENT_NOT_FOUND,
    });
    return payment;
  }

  /**
   * The DTO, with the client secret only for the owner, while the payment is open and its hold has time
   * left. On a plain read a Stripe outage just leaves the secret out (the rest is local data). When the
   * caller is about to pay (`forPaying`: create or retry), a missing secret would be an answer nobody can
   * use, so Stripe's failure surfaces as the 503/500 of `gateway`.
   */
  private async view(
    payment: PaymentDocument,
    reference: string | null,
    owner: boolean,
    now: Date,
    forPaying = false,
  ): Promise<PaymentDto> {
    if (!owner || !OPEN.includes(payment.status) || payment.holdEndsAt <= now) {
      return toDto(payment, reference);
    }
    if (forPaying) {
      const intent = await this.gateway(`reading payment ${payment.id}`, () =>
        this.stripe.retrievePaymentIntent(payment.stripePaymentIntentId),
      );
      return this.payableDto(payment, reference, intent.clientSecret);
    }
    try {
      const intent = await this.stripe.retrievePaymentIntent(
        payment.stripePaymentIntentId,
      );
      return this.payableDto(payment, reference, intent.clientSecret);
    } catch (e) {
      this.logger.error(
        `Payment ${payment.id}: client secret unavailable (${e instanceof Error ? e.message : String(e)})`,
      );
      return toDto(payment, reference);
    }
  }

  /**
   * A Stripe outage (network, rate limit, 5xx) is a 503 the user
   * can retry. Any other rejection means our request or configuration is wrong (e.g. amount_too_small,
   * a revoked key): retrying can't help, so it stays a loud, logged 500.
   */
  private async gateway<T>(what: string, call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (e) {
      if (!(e instanceof StripeApiError)) throw e;
      this.logger.error(
        `Stripe call failed while ${what} (${e.httpStatus} ${e.code ?? ''}): ${e.message}`,
      );
      if (!isRetryable(e)) {
        throw new AppException(
          HttpStatus.INTERNAL_SERVER_ERROR,
          ErrorCode.INTERNAL_ERROR,
          'The payment provider refused this request; it has been logged for the team',
        );
      }
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.SERVICE_UNAVAILABLE,
        'Payments are unavailable right now; try again in a moment',
      );
    }
  }
}

/** Stripe failures a later attempt can get past. */
function isRetryable(e: StripeApiError): boolean {
  return (
    e.code === 'network_error' || e.httpStatus === 429 || e.httpStatus >= 500
  );
}

/** A synthetic succeeded event for a capture the cancel job found before its webhook (stable id). */
function reconcileEvent(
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
function assertSameAmount(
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

/** The fields the handler reads; anything else is a malformed event (400). */
function parseEvent(rawBody: Buffer): StripeWebhookEvent {
  let event: Partial<StripeWebhookEvent> | null = null;
  try {
    event = JSON.parse(rawBody.toString('utf8')) as Partial<StripeWebhookEvent>;
  } catch {
    event = null;
  }
  const valid =
    !!event &&
    typeof event.id === 'string' &&
    event.id.startsWith('evt_') &&
    typeof event.type === 'string' &&
    typeof event.data?.object === 'object' &&
    event.data.object !== null &&
    // Every payment_intent.* event must name its PaymentIntent, and every refund event its refund.
    (!event.type.startsWith('payment_intent.') ||
      (typeof event.data.object.id === 'string' &&
        event.data.object.id.startsWith('pi_'))) &&
    (!REFUND_EVENTS.includes(event.type) ||
      (typeof event.data.object.id === 'string' &&
        event.data.object.id.startsWith('re_')));
  if (!valid) {
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.BAD_REQUEST,
      'Malformed Stripe event',
    );
  }
  return event as StripeWebhookEvent;
}

function toDto(
  p: PaymentDocument,
  reference: string | null,
  clientSecret?: string,
  publishableKey?: string,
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
    ...(clientSecret !== undefined &&
      publishableKey !== undefined && { publishableKey }),
    createdAt: p.createdAt,
  };
}
