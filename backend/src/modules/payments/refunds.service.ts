/**
 * PAY-03 / PAY-04 refunds: REFUNDS_SERVICE, the Stripe outbox dispatcher and the refund.* webhook handler
 * (ADR-0003). The pure rules live beside it: refund-status.ts (status mapping, back-off), refund-request.ts
 * (validation and the Stripe request) and refund-notices.ts (notifications and DTO).
 */
import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { assertOwner } from '../../common/auth/access';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import {
  BookingType,
  computeRefundQuote,
  NOTIFICATIONS_SERVICE,
  RefundReason,
  RefundStatus,
  type NotificationsService,
  type RefundQuote,
  type RefundQuoteInput,
  type RefundRecord,
  type RefundRequest,
  type RefundsService,
  type RefundSummary,
} from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import {
  NodeEnv,
  type EnvironmentVariables,
} from '../../config/env.validation';
import type { RefundDto } from './dto/refund.dto';
import { DUPLICATE_KEY, errorStack } from './payment-support';
import {
  assertPaymentCovers,
  assertRefundAmount,
  refundSubject,
  stripeRefundRequest,
} from './refund-request';
import {
  fromStripe,
  isLateFailure,
  isRefundTerminal,
  mayApply,
  refundBackoffMs,
  REFUND_EVENTS,
  stripeFailureReason,
} from './refund-status';
import { issuedNotice, toRefundDto, updatedNotice } from './refund-notices';
import { Payment, type PaymentDocument } from './schemas/payment.schema';
import { Refund, type RefundDocument } from './schemas/refund.schema';
import {
  STRIPE_GATEWAY,
  StripeApiError,
  type RefundInfo,
  type StripeGateway,
  type StripeWebhookEvent,
} from './stripe-gateway';
import { runInTransaction } from '../../common/utils/transaction';

export { REFUND_EVENTS };

/** The dispatcher's batch size. */
const BATCH = 100;
/** The outbox kick runs this long after refundFor, well after the caller's transaction commits. */
const KICK_DELAY_MS = 1_000;
const NOT_FOUND_MESSAGE = 'Refund not found';

type EventObject = StripeWebhookEvent['data']['object'];

/**
 * PAY-03 / PAY-04 (TRVL-69, TRVL-109, TRVL-161): REFUNDS_SERVICE.
 *
 * Transactional outbox (ADR-0003 amendment): `refundFor` only writes a PENDING refund and its
 * REFUND_ISSUED notification in the caller's session; Stripe is never called inside a transaction. The
 * dispatcher (kicked one second later, and every 60 s by the payments job) reads committed refunds only
 * and sends each to the Stripe Refunds API under an idempotency key. Stripe's answer and the
 * refund.* webhooks settle a refund PENDING -> REFUNDED | FAILED with ONE conditional update, so it is
 * settled, and the user notified, exactly once whatever the order or replays.
 */
@Injectable()
export class RefundsServiceImpl
  implements RefundsService, OnApplicationShutdown
{
  private readonly logger = new Logger(RefundsServiceImpl.name);
  private kick?: NodeJS.Timeout;

  constructor(
    @InjectModel(Refund.name) private readonly refunds: Model<Refund>,
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(STRIPE_GATEWAY) private readonly stripe: StripeGateway,
    @Inject(NOTIFICATIONS_SERVICE)
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Stops a pending dispatcher kick so the process can exit. */
  onApplicationShutdown(): void {
    if (this.kick) clearTimeout(this.kick);
    this.kick = undefined;
  }

  /* --------------------------------- REFUNDS_SERVICE contract --------------------------------- */

  /** PAY-03: the refund a cancellation would give (pure; nothing is recorded). */
  quote(input: RefundQuoteInput): RefundQuote {
    return computeRefundQuote(input);
  }

  /**
   * PAY-03 / PAY-04: records the refund of a booking (idempotent per booking slot) as PENDING with its
   * REFUND_ISSUED notice, inside the caller's session, and kicks the outbox dispatcher after commit. Only
   * a positive amount is a refund: nothing is recorded or sent for 0%.
   */
  async refundFor(
    request: RefundRequest,
    session?: ClientSession,
  ): Promise<RefundRecord | null> {
    if (request.quote.amountMinor === 0) return null;
    assertRefundAmount(request, this.platformCurrency());
    const payment = Types.ObjectId.isValid(request.paymentId)
      ? await this.payments
          .findById(request.paymentId, null, { session })
          .exec()
      : null;
    assertPaymentCovers(request, payment);
    await this.assertWithinPaid(request, payment, session);
    const { refund, inserted } = await this.recordRefund(
      request,
      payment,
      session,
    );
    if (inserted) {
      await this.notifications.notify(issuedNotice(refund), session);
      this.kickDispatcher();
    }
    return {
      refundId: refund.id,
      status: refund.status,
      amountMinor: refund.amountMinor,
    };
  }

  /**
   * Several refunds can share one PaymentIntent (FLT-27: a fare refund, then a cancellation), but together,
   * unless one failed, they never exceed what was paid.
   */
  private async assertWithinPaid(
    request: RefundRequest,
    payment: PaymentDocument,
    session?: ClientSession,
  ): Promise<void> {
    // Sum what the payment has already been refunded in OTHER slots (a FAILED refund returned nothing,
    // so it does not count). This request's own slot is excluded: a repeat of the same request finds its
    // existing refund through the upsert and must not count against itself.
    const [others] = await this.refunds
      .aggregate<{ total: number }>([
        {
          $match: {
            paymentId: payment._id,
            status: { $ne: RefundStatus.Failed },
            $nor: [
              {
                bookingType: request.bookingType,
                bookingId: new Types.ObjectId(request.bookingId),
              },
            ],
          },
        },
        { $group: { _id: null, total: { $sum: '$amountMinor' } } },
      ])
      .session(session ?? null)
      .exec();
    // Read in the caller's transaction, so the total and the write share one snapshot. Each cancellation
    // takes its slot on its own booking, which is the only one that can refund it.
    if (
      (others?.total ?? 0) + request.quote.amountMinor >
      payment.amountMinor
    ) {
      throw new Error(
        `The refund for ${refundSubject(request)} would take the refunds of payment ${payment.id} above the ${payment.amountMinor} paid`,
      );
    }
  }

  /** Upserts the PENDING refund of the booking's slot; `inserted` is true only for the call that created it. */
  private async recordRefund(
    request: RefundRequest,
    payment: PaymentDocument,
    session?: ClientSession,
  ): Promise<{ refund: RefundDocument; inserted: boolean }> {
    const { quote } = request;
    const forBooking = {
      bookingType: request.bookingType,
      bookingId: new Types.ObjectId(request.bookingId),
    };
    let inserted = false;
    try {
      const res = await this.refunds
        .updateOne(
          forBooking,
          {
            $setOnInsert: {
              paymentId: payment._id,
              userId: payment.userId,
              amountMinor: quote.amountMinor,
              currency: quote.currency,
              refundPercent: quote.refundPercent,
              tierApplied: quote.tierApplied
                ? {
                    daysBefore: quote.tierApplied.daysBefore,
                    percent: quote.tierApplied.refundPercent,
                  }
                : null,
              reason: request.reason,
              status: RefundStatus.Pending,
            },
          },
          { upsert: true, session },
        )
        .exec();
      inserted = res.upsertedCount === 1;
    } catch (e) {
      // Outside a transaction a concurrent first call may win the unique index: return its record.
      if (session || (e as { code?: number }).code !== DUPLICATE_KEY) throw e;
    }
    const refund = await this.refunds
      .findOne(forBooking, null, { session })
      .exec();
    if (!refund) {
      throw new Error(
        `The refund for ${refundSubject(request)} was written but cannot be read`,
      );
    }
    return { refund, inserted };
  }

  /** The refund of a booking slot, or null (PAY-03: shown on the booking). */
  async summaryFor(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<RefundSummary | null> {
    if (!Types.ObjectId.isValid(bookingId)) return null;
    const refund = await this.refunds
      .findOne({ bookingType, bookingId: new Types.ObjectId(bookingId) })
      .exec();
    return refund
      ? {
          id: refund.id,
          status: refund.status,
          amountMinor: refund.amountMinor,
          currency: refund.currency,
        }
      : null;
  }

  /** GET /api/refunds/:id: the owner or an admin; anyone else gets the 404 of an unknown id (ACC-11). */
  async findForUser(user: AuthUser, id: string): Promise<RefundDto> {
    const refund = Types.ObjectId.isValid(id)
      ? await this.refunds.findById(id).exec()
      : null;
    if (!refund) throw notFound();
    assertOwner(user, refund.userId, {
      bypassRoles: [Role.Admin],
      notFound: true,
      notFoundMessage: NOT_FOUND_MESSAGE,
    });
    return toRefundDto(refund);
  }

  /* ------------------------------------- late refunds ------------------------------------- */

  /**
   * PAY-01 (ADR-0003): the full refund owed for a payment whose booking can't be confirmed, keyed by the
   * payment, written in the webhook's transaction with its REFUND_ISSUED notice (once, on insert).
   */
  async recordLateRefund(
    payment: PaymentDocument,
    session: ClientSession,
  ): Promise<void> {
    const res = await this.refunds
      .updateOne(
        { paymentId: payment._id },
        {
          $setOnInsert: {
            bookingType: payment.bookingType,
            bookingId: payment.bookingId,
            userId: payment.userId,
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            refundPercent: 100,
            tierApplied: null,
            reason: RefundReason.HoldExpired,
            status: RefundStatus.Pending,
          },
        },
        { upsert: true, session },
      )
      .exec();
    if (res.upsertedCount === 1) {
      const refund = await this.refunds
        .findOne({ paymentId: payment._id }, null, { session })
        .exec();
      if (refund)
        await this.notifications.notify(issuedNotice(refund), session);
    }
  }

  /** After the webhook's commit: sends the late refund of this payment at once. */
  async sendLateRefund(paymentId: Types.ObjectId): Promise<void> {
    const refund = await this.refunds.findOne({ paymentId }).exec();
    if (refund?.status === RefundStatus.Pending && !refund.stripeRefundId) {
      await this.sendRefund(refund);
    }
  }

  /* --------------------------------------- dispatcher --------------------------------------- */

  /**
   * The outbox: sends every committed PENDING refund Stripe does not have yet (any reason) once its
   * back-off has passed. Returns how many Stripe accepted.
   */
  async dispatchPendingRefunds(now: Date = new Date()): Promise<number> {
    const pending = await this.refunds
      .find({
        status: RefundStatus.Pending,
        stripeRefundId: { $exists: false },
        $or: [
          { nextAttemptAt: { $exists: false } },
          { nextAttemptAt: { $lte: now } },
        ],
      })
      .sort({ createdAt: 1 })
      .limit(BATCH)
      .exec();
    let sent = 0;
    for (const refund of pending) {
      // One refund failing (e.g. its payment lookup throws) never stops the rest of the batch.
      try {
        if (await this.sendRefund(refund, now)) sent += 1;
      } catch (e) {
        this.logger.error(
          `Refund ${refund.id} could not be dispatched; the next run tries again`,
          errorStack(e),
        );
      }
    }
    return sent;
  }

  /**
   * Asks Stripe for one refund (idempotent: `late-refund:<paymentId>` for HOLD_EXPIRED, unchanged since
   * PAY-01, otherwise `refund:<refundId>`) and applies the status Stripe answers at once. A refusal about
   * the charge closes it as FAILED; any other failure leaves it PENDING and backs it off.
   */
  async sendRefund(
    refund: RefundDocument,
    now: Date = new Date(),
  ): Promise<boolean> {
    const payment = await this.payments.findById(refund.paymentId).exec();
    if (!payment) {
      this.logger.error(`Refund ${refund.id}: its payment is missing`);
      return false;
    }
    let info: RefundInfo;
    try {
      info = await this.stripe.createRefund(
        stripeRefundRequest(refund, payment),
      );
    } catch (e) {
      await this.onSendFailure(refund, payment, e, now);
      return false;
    }
    const status = fromStripe(info.status);
    await this.settle(refund._id, status, {
      stripeRefundId: info.id,
      ...(status === RefundStatus.Failed && {
        failureReason: stripeFailureReason(info.failureReason),
      }),
    });
    if (refund.reason === RefundReason.HoldExpired) {
      this.logger.warn(
        `Payment ${payment.id} of ${payment.bookingType} booking ${payment.bookingId.toHexString()} could not confirm the booking; refunded in full (${info.id})`,
      );
    }
    return true;
  }

  /**
   * Stripe did not take the refund. A refusal about the charge closes it as FAILED, once; anything else
   * (an outage, a revoked key) leaves it PENDING and backs the next send off.
   */
  private async onSendFailure(
    refund: RefundDocument,
    payment: PaymentDocument,
    e: unknown,
    now: Date,
  ): Promise<void> {
    if (e instanceof StripeApiError && isRefundTerminal(e)) {
      await this.settle(refund._id, RefundStatus.Failed, {
        // Stripe's code only: its text is never repeated (ADR-0003).
        failureReason: stripeFailureReason(e.code),
      });
      this.logger.error(
        `Refund ${refund.id} for payment ${payment.id} was refused by Stripe (${e.httpStatus} ${e.code ?? ''}); marked FAILED`,
      );
      return;
    }
    const delay = refundBackoffMs(refund.sendAttempts);
    await this.refunds
      .updateOne(
        { _id: refund._id, status: RefundStatus.Pending },
        {
          $set: { nextAttemptAt: new Date(now.getTime() + delay) },
          $inc: { sendAttempts: 1 },
        },
      )
      .exec();
    this.logger.error(
      `Refund ${refund.id} for payment ${payment.id} could not be requested; sent again in ${delay / 60_000} min`,
      errorStack(e),
    );
  }

  /* ---------------------------------------- webhook ---------------------------------------- */

  /**
   * refund.created / refund.updated / refund.failed, inside the webhook's transaction (which also records
   * the event id, so a replay never gets here). The refund is found by its Stripe id or, when the
   * webhook beats the dispatcher saving that id, by metadata.refundId. Only a PENDING refund changes.
   */
  async applyRefundEvent(
    event: StripeWebhookEvent,
    session: ClientSession,
  ): Promise<void> {
    const o = event.data.object;
    const stripeRefundId = o.id!;
    const refund = await this.findRefundOfEvent(o, stripeRefundId, session);
    if (!refund) {
      this.logger.warn(
        `Stripe event ${event.id}: refund ${stripeRefundId} is not one of ours; ignored`,
      );
      return;
    }
    const status =
      event.type === 'refund.failed'
        ? RefundStatus.Failed
        : fromStripe(o.status);
    if (!refund.stripeRefundId) {
      await this.refunds
        .updateOne(
          { _id: refund._id },
          { $set: { stripeRefundId } },
          { session },
        )
        .exec();
    }
    if (status === RefundStatus.Pending) return;
    const lateFailure = isLateFailure(
      refund.status,
      status,
      event.type,
      o.status,
    );
    if (!mayApply(refund.status, status, lateFailure)) {
      // FAILED is final and nothing returns to PENDING: a stale or reordered event (e.g. `succeeded`
      // delivered after `failed`) changes nothing. Stripe's code only, never its message.
      this.logger.warn(
        `Refund ${refund.id} (Stripe ${stripeRefundId}) is ${refund.status} but Stripe event ${event.id} reports ${status}; left unchanged`,
      );
      return;
    }
    await this.settleIn(
      session,
      refund._id,
      status,
      status === RefundStatus.Failed
        ? stripeFailureReason(o.failure_reason)
        : undefined,
      lateFailure ? stripeRefundId : undefined,
    );
    if (lateFailure) {
      this.logger.error(
        `Refund ${refund.id} (Stripe ${stripeRefundId}) was REFUNDED but Stripe event ${event.id} reports it FAILED (${stripeFailureReason(o.failure_reason)}); now FAILED, the customer was told`,
      );
    }
  }

  /**
   * The refund an event is about: by Stripe's id, else (the webhook beat the dispatcher saving that id)
   * by metadata.refundId, else a late refund by metadata.paymentId.
   */
  private async findRefundOfEvent(
    o: EventObject,
    stripeRefundId: string,
    session: ClientSession,
  ): Promise<RefundDocument | null> {
    const known = await this.refunds
      .findOne({ stripeRefundId }, null, { session })
      .exec();
    if (known) return known;
    const metaId = o.metadata?.refundId;
    if (metaId) return this.findByMetaRefund(metaId, session);
    const metaPayment = o.metadata?.paymentId;
    if (!metaPayment || !Types.ObjectId.isValid(metaPayment)) return null;
    // A late refund (PAY-01 metadata: paymentId and reason only) whose Stripe id is not saved yet.
    return this.refunds
      .findOne(
        {
          paymentId: new Types.ObjectId(metaPayment),
          reason: RefundReason.HoldExpired,
          stripeRefundId: { $exists: false },
        },
        null,
        { session },
      )
      .exec();
  }

  private async findByMetaRefund(
    metaId: string,
    session: ClientSession,
  ): Promise<RefundDocument | null> {
    if (!Types.ObjectId.isValid(metaId)) return null;
    const byMeta = await this.refunds
      .findById(metaId, null, { session })
      .exec();
    // Another Stripe refund already belongs to it: this event is not about our refund.
    return byMeta && !byMeta.stripeRefundId ? byMeta : null;
  }

  /* ---------------------------------------- helpers ---------------------------------------- */

  /**
   * Saves Stripe's id and, for a final status, moves the refund out of PENDING with its notice, in one
   * transaction. The update is conditional on PENDING, so a refund already settled by a webhook is left
   * alone and nobody is notified twice.
   */
  private async settle(
    id: Types.ObjectId,
    status: RefundStatus,
    fields: { stripeRefundId?: string; failureReason?: string },
  ): Promise<void> {
    await runInTransaction(this.connection, async (session) => {
      if (fields.stripeRefundId) {
        const res = await this.refunds
          .updateOne(
            { _id: id },
            { $set: { stripeRefundId: fields.stripeRefundId } },
            { session },
          )
          .exec();
        if (res.matchedCount !== 1) {
          this.logger.error(
            `Stripe refund ${fields.stripeRefundId} was created but refund ${id.toHexString()} could not be updated`,
          );
        }
      }
      if (status !== RefundStatus.Pending) {
        await this.settleIn(session, id, status, fields.failureReason);
      }
    });
  }

  private async settleIn(
    session: ClientSession,
    id: Types.ObjectId,
    status: RefundStatus,
    failureReason: string | undefined,
    lateFailureOf?: string,
  ): Promise<void> {
    // Normally only PENDING settles. A verified Stripe failure of THIS Stripe refund may also overturn
    // REFUNDED (never the other way round), in the same atomic update that notifies the owner.
    const from =
      status === RefundStatus.Failed && lateFailureOf
        ? {
            $or: [
              { status: RefundStatus.Pending },
              { status: RefundStatus.Refunded, stripeRefundId: lateFailureOf },
            ],
          }
        : { status: RefundStatus.Pending };
    const updated = await this.refunds
      .findOneAndUpdate(
        { _id: id, ...from },
        { $set: { status, ...(failureReason && { failureReason }) } },
        { returnDocument: 'after', session },
      )
      .exec();
    if (updated) {
      await this.notifications.notify(updatedNotice(updated), session);
    }
  }

  /** One pending kick at a time; never in tests (they call the dispatcher with a fixed time). */
  private kickDispatcher(): void {
    if (this.config.get('NODE_ENV', { infer: true }) === NodeEnv.Test) return;
    if (this.kick) return;
    this.kick = setTimeout(() => {
      this.kick = undefined;
      this.dispatchPendingRefunds().catch((e: unknown) =>
        this.logger.error(
          'Dispatching pending refunds failed; the payments job retries them',
          errorStack(e),
        ),
      );
    }, KICK_DELAY_MS);
    this.kick.unref();
  }

  private platformCurrency(): string {
    return this.config.get('PLATFORM_CURRENCY', { infer: true });
  }
}

function notFound(): AppException {
  return new AppException(
    HttpStatus.NOT_FOUND,
    ErrorCode.NOT_FOUND,
    NOT_FOUND_MESSAGE,
  );
}
