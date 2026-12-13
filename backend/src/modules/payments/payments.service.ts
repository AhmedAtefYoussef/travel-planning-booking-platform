/**
 * PAY-01 / PAY-02 / PAY-04 (ADR-0003): the payments facade. It owns the user endpoints and the Stripe
 * webhook entry point and delegates to cohesive collaborators in this folder: PaymentIntentFactory
 * (creating the PaymentIntent), CaptureSettler (applying a capture), ExpiredIntentCleaner (the cancel job)
 * and the pure helpers in stripe-event.ts and payment-support.ts.
 */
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
  FLIGHT_CHANGE_PAYABLE_BOOKING,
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
import { runInTransaction } from '../../common/utils/transaction';
import type { EnvironmentVariables } from '../../config/env.validation';
import { CaptureSettler } from './capture-settler';
import type { CreatePaymentDto, PaymentDto } from './dto/payment.dto';
import { ExpiredIntentCleaner, JOB_BATCH } from './expired-intent-cleaner';
import { PaymentIntentFactory } from './payment-intent-factory';
import {
  errorStack,
  EventReplay,
  isDuplicateKey,
  isRetryable,
  OPEN,
  toDto,
} from './payment-support';
import { RefundsServiceImpl } from './refunds.service';
import {
  Payment,
  PaymentStatus,
  type PaymentDocument,
} from './schemas/payment.schema';
import { StripeEvent } from './schemas/stripe-event.schema';
import {
  STRIPE_GATEWAY,
  StripeApiError,
  type PaymentIntentInfo,
  type StripeGateway,
  type StripeWebhookEvent,
} from './stripe-gateway';
import { parseStripeEvent } from './stripe-event';
import { verifyStripeSignature } from './stripe-signature';

export { JOB_BATCH };

const MAX_ERROR_LENGTH = 500;

/** One answer for an unknown id and for someone else's payment, so a stranger learns nothing (ACC-11). */
const PAYMENT_NOT_FOUND = 'Payment not found';

/** The booking types that can be paid; a request value is only ever matched against this constant list. */
const PAYABLE_TYPES: readonly BookingType[] = [
  BookingType.Flight,
  BookingType.Hotel,
  BookingType.FlightChange,
];

/** Applies one verified webhook event. */
type WebhookHandler = (event: StripeWebhookEvent) => Promise<void>;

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

  private readonly intents: PaymentIntentFactory;
  private readonly captures: CaptureSettler;
  private readonly cleaner: ExpiredIntentCleaner;

  /**
   * Webhook routing (ADR-0003): event type -> the handler that applies it. Every handler records the event
   * id in the same transaction, so a redelivery is a no-op (EventReplay). Types not listed here are only
   * recorded, so Stripe stops redelivering them.
   */
  private readonly webhookHandlers: ReadonlyMap<string, WebhookHandler>;

  constructor(
    @InjectModel(Payment.name) private readonly payments: Model<Payment>,
    @InjectModel(StripeEvent.name) private readonly events: Model<StripeEvent>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(STRIPE_GATEWAY) private readonly stripe: StripeGateway,
    @Inject(FLIGHT_PAYABLE_BOOKING) private readonly flights: PayableBooking,
    @Inject(HOTEL_PAYABLE_BOOKING) private readonly hotels: PayableBooking,
    @Inject(FLIGHT_CHANGE_PAYABLE_BOOKING)
    private readonly flightChanges: PayableBooking,
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly refunds: RefundsServiceImpl,
    @Inject(BOOKING_PROVIDERS) private readonly providers: BookingProviders,
    @Inject(AIRLINE_STATUS) private readonly airlines: ProviderStatus,
    @Inject(HOTEL_STATUS) private readonly hotelStatus: ProviderStatus,
  ) {
    // Every collaborator reads this service's members when it runs (not now), so they stay swappable.
    this.intents = new PaymentIntentFactory(
      payments,
      stripe,
      (what, call) => this.gateway(what, call),
      () => this.keyInUseWaitsMs,
    );
    this.captures = new CaptureSettler({
      payments,
      refunds,
      logger: this.logger,
      inTransaction: (event, work) => this.inTransaction(event, work),
      payable: (type) => this.payable(type),
      hasInactiveProvider: (payment) => this.hasInactiveProvider(payment),
    });
    this.cleaner = new ExpiredIntentCleaner({
      payments,
      stripe,
      logger: this.logger,
      onSucceeded: (event) => this.onSucceeded(event),
    });
    const refundEvent: WebhookHandler = (event) =>
      // PAY-03: settles a PENDING refund once; the event id is recorded in the same transaction.
      this.inTransaction(event, (session) =>
        this.refunds.applyRefundEvent(event, session),
      );
    this.webhookHandlers = new Map<string, WebhookHandler>([
      ['payment_intent.succeeded', (event) => this.onSucceeded(event)],
      ['payment_intent.payment_failed', (event) => this.onFailed(event)],
      ['payment_intent.canceled', (event) => this.onCanceled(event)],
      ['refund.created', refundEvent],
      ['refund.updated', refundEvent],
      ['refund.failed', refundEvent],
    ]);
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
      PAYABLE_TYPES.find((t) => t === dto.bookingType) ?? BookingType.Hotel;
    const bookingId = new Types.ObjectId(dto.bookingId).toHexString();
    const booking = await this.payable(bookingType).getPayable(
      bookingId,
      user.id,
    );
    assertPayable(booking, { now, platformCurrency: this.platformCurrency() });
    await this.assertProviderActive(bookingType, bookingId);
    const request = { bookingType, bookingId, userId: user.id, booking };
    const existing = await this.intents.findOpen(request);
    if (existing) {
      return this.view(existing, booking.reference, true, now, true);
    }
    const outcome = await this.intents.requestIntent(request);
    if ('open' in outcome) {
      return this.view(outcome.open, booking.reference, true, now, true);
    }
    return this.intents.record(request, outcome.intent, now);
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
    const intent = await this.retrieveForRetry(payment, id);
    if (intent?.status === 'succeeded') {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.INVALID_STATE_TRANSITION,
        'Stripe already took this payment; the booking is being confirmed',
      );
    }
    if (intent === null || intent.status === 'canceled') {
      return this.startOver(user, payment, now);
    }
    return this.reopen(
      user,
      id,
      payment,
      booking.reference,
      intent.clientSecret,
      now,
    );
  }

  /** The payment's PaymentIntent at Stripe, or null when Stripe no longer has it. */
  private retrieveForRetry(
    payment: PaymentDocument,
    id: string,
  ): Promise<PaymentIntentInfo | null> {
    return this.gateway(`retrying payment ${id}`, async () => {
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
  }

  /** The PaymentIntent is gone or cancelled: close this payment and start a fresh one. */
  private async startOver(
    user: AuthUser,
    payment: PaymentDocument,
    now: Date,
  ): Promise<PaymentDto> {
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

  /** FAILED -> REQUIRES_PAYMENT for another attempt on the same PaymentIntent. */
  private async reopen(
    user: AuthUser,
    id: string,
    payment: PaymentDocument,
    reference: string | null,
    clientSecret: string,
    now: Date,
  ): Promise<PaymentDto> {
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
    return toDto(current, reference, clientSecret);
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
    // Signature check first: nothing from the body is read before its HMAC matched.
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
    // From here the event is trusted; its handler records the event id in the same transaction.
    const event = parseStripeEvent(rawBody);
    try {
      const handler =
        this.webhookHandlers.get(event.type) ??
        ((e: StripeWebhookEvent) =>
          this.inTransaction(e, () => Promise.resolve()));
      await handler(event);
    } catch (e) {
      this.failWebhook(event, e);
    }
  }

  /** An already-processed event is answered 200; anything else is logged and rethrown as a 5xx. */
  private failWebhook(event: StripeWebhookEvent, e: unknown): void {
    // An already-processed event is answered 200 so Stripe stops retrying it.
    if (e instanceof EventReplay) return;
    this.logger.error(
      `Stripe event ${event.id} (${event.type}) failed; Stripe will redeliver it`,
      errorStack(e),
    );
    // Always a 5xx (never the 404/409 of a domain error), so Stripe keeps redelivering the event.
    throw e instanceof AppException
      ? new Error(`Stripe event ${event.id} could not be applied: ${e.message}`)
      : e;
  }

  /**
   * payment_intent.succeeded (also used by the cancel job when Stripe reports a capture before the
   * webhook arrived): the payment becomes SUCCEEDED and the booking is confirmed, or, when it can no
   * longer be, a full refund is recorded in the same transaction and requested after commit.
   */
  private onSucceeded(event: StripeWebhookEvent): Promise<void> {
    return this.captures.settle(event);
  }

  /** payment_intent.canceled: an open payment is closed. */
  private onCanceled(event: StripeWebhookEvent): Promise<void> {
    return this.inTransaction(event, async (session) => {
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
          errorStack(e),
        ),
      );
  }

  /**
   * Event-id idempotency: records the event id and applies `work` in one transaction. A recorded id (the
   * unique index) means a replay, which throws EventReplay before `work` runs.
   */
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
        if (isDuplicateKey(e)) throw new EventReplay(event.id);
        throw e;
      }
      return work(session);
    });
  }

  /* ------------------------------------- jobs ------------------------------------- */

  /**
   * PAY-01: when the hold has expired, its PaymentIntent is cancelled so it can no longer be paid; a
   * capture Stripe already made is applied as the succeeded webhook would. Returns how many were closed.
   */
  cancelExpiredIntents(now: Date = new Date()): Promise<number> {
    return this.cleaner.cancelExpired(now);
  }

  /**
   * PAY-01: cancels the open PaymentIntent of a hold that was released early (FLT-06 airline
   * cancellation, ACC-15 deactivation). Failure-tolerant: the expiry job stays the safety net.
   */
  cancelOpenIntentForBooking(
    bookingType: BookingType,
    bookingId: string,
  ): Promise<void> {
    return this.cleaner.cancelOpenForBooking(bookingType, bookingId);
  }

  /* ------------------------------------- helpers ------------------------------------- */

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

  private payable(type: BookingType): PayableBooking {
    switch (type) {
      case BookingType.Flight:
        return this.flights;
      case BookingType.FlightChange:
        return this.flightChanges;
      default:
        return this.hotels;
    }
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
      return toDto(payment, reference, intent.clientSecret);
    }
    try {
      const intent = await this.stripe.retrievePaymentIntent(
        payment.stripePaymentIntentId,
      );
      return toDto(payment, reference, intent.clientSecret);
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
