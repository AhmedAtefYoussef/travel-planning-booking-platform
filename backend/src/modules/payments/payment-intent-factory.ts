/**
 * Creates the Stripe PaymentIntent of a booking and records its payment (PAY-01, PAY-02, ADR-0003).
 * A plain class built by PaymentsService (not a Nest provider) so the service keeps its constructor.
 */
import { HttpStatus } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { type BookingType, type PayableSnapshot } from '../../common/contracts';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { PaymentDto } from './dto/payment.dto';
import { isDuplicateKey, OPEN, toDto } from './payment-support';
import {
  Payment,
  PaymentStatus,
  type PaymentDocument,
} from './schemas/payment.schema';
import {
  StripeApiError,
  type PaymentIntentInfo,
  type StripeGateway,
} from './stripe-gateway';

/** Stripe's answer to a request whose idempotency key another request is still using. */
const KEY_IN_USE = 'idempotency_key_in_use';

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** The booking a payment is for. */
export interface PaymentTarget {
  bookingType: BookingType;
  bookingId: string;
}

/** What is needed to start paying a booking. */
export interface IntentRequest extends PaymentTarget {
  userId: string;
  booking: PayableSnapshot;
}

/** Either Stripe's PaymentIntent, or the open payment a concurrent request stored first. */
export type IntentOutcome =
  { intent: PaymentIntentInfo } | { open: PaymentDocument };

/** Wraps a Stripe call: an outage becomes a 503, any other rejection a logged 500. */
export type GatewayCall = <T>(
  what: string,
  call: () => Promise<T>,
) => Promise<T>;

export class PaymentIntentFactory {
  constructor(
    private readonly payments: Model<Payment>,
    private readonly stripe: StripeGateway,
    private readonly gateway: GatewayCall,
    /** Waits (ms) between looks for the payment a concurrent request is creating; read per call. */
    private readonly waitsMs: () => readonly number[],
  ) {}

  /** The payment of this booking that can still be paid, if any. */
  findOpen(target: PaymentTarget): Promise<PaymentDocument | null> {
    return this.payments.findOne(forBooking(target, OPEN)).exec();
  }

  /**
   * Asks Stripe for the booking's PaymentIntent under the idempotency key
   * `checkout:<type>:<id>:<generation>`. Only CLOSED payments count towards the generation: concurrent
   * first clicks see 0 and share one key (one PaymentIntent), while a booking whose last PaymentIntent was
   * cancelled gets a new key.
   *
   * Stripe answers `idempotency_key_in_use` while another request is still creating the SAME
   * PaymentIntent. That request will store the payment, so wait briefly (bounded) and hand back its open
   * payment; never a 503, which would claim Stripe is down.
   */
  async requestIntent(request: IntentRequest): Promise<IntentOutcome> {
    const generation = await this.payments
      .countDocuments({
        bookingType: request.bookingType,
        bookingId: new Types.ObjectId(request.bookingId),
        status: { $nin: OPEN },
      })
      .exec();
    let intent = await this.createIntent(request, generation);
    for (const wait of this.waitsMs()) {
      if (intent) break;
      await sleep(wait);
      const open = await this.findOpen(request);
      if (open) return { open };
      intent = await this.createIntent(request, generation);
    }
    if (!intent) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.PAYMENT_IN_PROGRESS,
        'A payment for this booking is being created by another request. Try again in a moment',
      );
    }
    return { intent };
  }

  /** One Stripe call; null when a concurrent request holds the idempotency key right now. */
  private createIntent(
    request: IntentRequest,
    generation: number,
  ): Promise<PaymentIntentInfo | null> {
    const { bookingType, bookingId, userId, booking } = request;
    return this.gateway(
      `creating a PaymentIntent for ${bookingType} booking ${bookingId}`,
      async () => {
        try {
          return await this.stripe.createPaymentIntent({
            amountMinor: booking.amountMinor,
            currency: booking.currency,
            metadata: { bookingType, bookingId, userId },
            idempotencyKey: `checkout:${bookingType}:${bookingId}:${generation}`,
          });
        } catch (e) {
          // A concurrent request holds this key right now: not an outage.
          if (e instanceof StripeApiError && e.code === KEY_IN_USE) {
            return null;
          }
          throw e;
        }
      },
    );
  }

  /**
   * Stores the payment of a freshly created PaymentIntent and returns it with its client secret. If a
   * concurrent request stored the same PaymentIntent first (unique index), that payment is returned while
   * it is still open.
   */
  async record(
    request: IntentRequest,
    intent: PaymentIntentInfo,
    now: Date,
  ): Promise<PaymentDto> {
    const { booking } = request;
    try {
      const [created] = await this.payments.create([
        {
          bookingType: request.bookingType,
          bookingId: new Types.ObjectId(request.bookingId),
          userId: new Types.ObjectId(request.userId),
          stripePaymentIntentId: intent.id,
          amountMinor: booking.amountMinor,
          currency: booking.currency,
          status: PaymentStatus.RequiresPayment,
          holdEndsAt: booking.holdExpiresAt,
          attemptStartedAt: now,
        },
      ]);
      return toDto(created, booking.reference, intent.clientSecret);
    } catch (e) {
      if (!isDuplicateKey(e)) {
        // Leave the PaymentIntent alone: its client secret never left this server, so nobody can pay it,
        // and the next attempt asks Stripe with the same key and gets this very intent back to record.
        // Cancelling it here would make that replay hand back a cancelled intent stored as payable.
        throw e;
      }
      // A concurrent request stored the same PaymentIntent first: return that payment if still open.
      const winner = await this.payments
        .findOne({ stripePaymentIntentId: intent.id })
        .exec();
      if (winner && OPEN.includes(winner.status)) {
        return toDto(winner, booking.reference, intent.clientSecret);
      }
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'This payment changed while it was being created. Try again',
      );
    }
  }
}

/** The filter for a booking's payments, optionally narrowed to some statuses. */
function forBooking(target: PaymentTarget, statuses: readonly PaymentStatus[]) {
  return {
    bookingType: target.bookingType,
    bookingId: new Types.ObjectId(target.bookingId),
    status: { $in: statuses },
  };
}
