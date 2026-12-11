import { Types } from 'mongoose';
import { Role, type AuthUser } from '../../common/auth/auth.types';
import { AppException } from '../../common/errors/app.exception';
import {
  BookingStatus,
  BookingType,
  type PayableSnapshot,
} from '../../common/contracts';
import { PaymentsService } from './payments.service';
import { PaymentStatus } from './schemas/payment.schema';
import { StripeApiError } from './stripe-gateway';
import { signStripePayload } from './stripe-signature';

const SECRET = 'whsec_placeholder';
const user = {
  id: new Types.ObjectId().toHexString(),
  role: Role.User,
} as AuthUser;
const bookingId = new Types.ObjectId().toHexString();

const exec = <T>(v: T) => ({ exec: () => Promise.resolve(v) });

function snapshot(over: Partial<PayableSnapshot> = {}): PayableSnapshot {
  return {
    bookingType: BookingType.Flight,
    bookingId,
    userId: user.id,
    status: BookingStatus.PendingPayment,
    amountMinor: 10_000,
    currency: 'USD',
    holdExpiresAt: new Date(Date.now() + 60_000),
    policiesAcceptedAt: new Date(),
    policiesVersion: '0123456789abcdef',
    reference: null,
    ...over,
  };
}

function setup(due: unknown[] = [], publishableKey?: string) {
  const stripe = {
    retrieveAccountId: jest.fn(),
    createPaymentIntent: jest.fn(),
    retrievePaymentIntent: jest.fn(),
    cancelPaymentIntent: jest.fn(),
    createRefund: jest.fn(),
  };
  const payments = {
    findOne: jest.fn((): { exec: () => Promise<unknown> } => exec(null)),
    findById: jest.fn(() => exec(null)),
    countDocuments: jest.fn(() => exec(0)),
    find: jest.fn(() => ({
      sort: () => ({ limit: () => exec(due) }),
    })),
    updateOne: jest.fn(() => exec({ modifiedCount: 1 })),
    create: jest.fn(),
  };
  const refunds = {
    recordLateRefund: jest.fn(),
    sendLateRefund: jest.fn(),
    applyRefundEvent: jest.fn(),
  };
  const flights = { getPayable: jest.fn().mockResolvedValue(snapshot()) };
  const providers = {
    providersOf: jest
      .fn()
      .mockResolvedValue({ providerType: 'AIRLINE', providerIds: ['a1'] }),
  };
  const airlines = {
    findMany: jest
      .fn()
      .mockResolvedValue([{ id: 'a1', name: 'Air', isActive: true }]),
  };
  const hotelStatus = { findMany: jest.fn().mockResolvedValue([]) };
  const config = {
    get: jest.fn((key: string) =>
      key === 'STRIPE_WEBHOOK_SECRET'
        ? SECRET
        : key === 'STRIPE_PUBLISHABLE_KEY'
          ? publishableKey
          : 'USD',
    ),
  };
  const keyCheck = {
    assertConfigured: jest.fn(),
  };
  const service = new PaymentsService(
    payments as never,
    {} as never,
    {} as never,
    stripe,
    flights as never,
    {} as never,
    config as never,
    refunds as never,
    providers,
    airlines as never,
    hotelStatus as never,
    keyCheck as never,
  );
  const log = {
    error: jest
      .spyOn(service['logger'], 'error')
      .mockImplementation(() => undefined),
    warn: jest
      .spyOn(service['logger'], 'warn')
      .mockImplementation(() => undefined),
  };
  return {
    service,
    stripe,
    payments,
    refunds,
    log,
    providers,
    airlines,
    hotelStatus,
    flights,
    keyCheck,
  };
}

/** A stored payment, open unless said otherwise. */
function paymentDoc(over: Record<string, unknown> = {}) {
  return {
    _id: new Types.ObjectId(),
    id: new Types.ObjectId().toHexString(),
    userId: new Types.ObjectId(user.id),
    bookingType: BookingType.Flight,
    bookingId: new Types.ObjectId(bookingId),
    stripePaymentIntentId: 'pi_open',
    status: PaymentStatus.RequiresPayment,
    amountMinor: 10_000,
    currency: 'USD',
    attempts: 0,
    checkAttempts: 0,
    holdEndsAt: new Date(Date.now() + 60_000),
    createdAt: new Date(),
    ...over,
  };
}

describe('PaymentsService (PAY-01)', () => {
  it('turns a Stripe outage into 503 SERVICE_UNAVAILABLE, never a raw 500', async () => {
    const { service, stripe } = setup();
    stripe.createPaymentIntent.mockRejectedValue(
      new StripeApiError('down', 503, 'network_error'),
    );
    await expect(
      service.create(user, { bookingType: BookingType.Flight, bookingId }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });

  it.each([
    ['a rate limit', 429, 'rate_limit'],
    ['a Stripe server error', 500, 'api_error'],
  ])(
    'answers 503 for %s, which a retry can fix',
    async (_name, status, code) => {
      const { service, stripe } = setup();
      stripe.createPaymentIntent.mockRejectedValue(
        new StripeApiError('busy', status, code),
      );
      await expect(
        service.create(user, { bookingType: BookingType.Flight, bookingId }),
      ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    },
  );

  describe('concurrent creation (idempotency_key_in_use)', () => {
    const inUse = () =>
      new StripeApiError('busy', 409, 'idempotency_key_in_use');
    const quick = (service: PaymentsService) =>
      Object.assign(service, { keyInUseWaitsMs: [0, 0, 0] });

    it('PAY-01 hands back the payment the concurrent request stored, never a 503', async () => {
      const { service, stripe, payments } = setup();
      quick(service);
      stripe.createPaymentIntent.mockRejectedValue(inUse());
      stripe.retrievePaymentIntent.mockResolvedValue({
        id: 'pi_open',
        clientSecret: 'pi_open_secret_x',
        status: 'requires_payment_method',
        amountMinor: 10_000,
        currency: 'USD',
      });
      const winner = paymentDoc();
      // Nothing at first; the winner has stored its payment by the second look.
      payments.findOne
        .mockImplementationOnce(() => exec(null))
        .mockImplementation(() => exec(winner));
      await expect(
        service.create(user, { bookingType: BookingType.Flight, bookingId }),
      ).resolves.toMatchObject({
        id: winner.id,
        paymentIntentId: 'pi_open',
        clientSecret: 'pi_open_secret_x',
      });
      expect(stripe.createPaymentIntent).toHaveBeenCalledTimes(1);
    });

    it('PAY-01 answers 409 PAYMENT_IN_PROGRESS, not 503, when the payment never appears', async () => {
      const { service, stripe } = setup();
      quick(service);
      stripe.createPaymentIntent.mockRejectedValue(inUse());
      const err = await service
        .create(user, { bookingType: BookingType.Flight, bookingId })
        .catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'PAYMENT_IN_PROGRESS' });
      expect((err as AppException).getStatus()).toBe(409);
      // Bounded: the first try plus one per wait.
      expect(stripe.createPaymentIntent).toHaveBeenCalledTimes(4);
    });

    it('PAY-01 records the payment itself when the key frees up while it waits', async () => {
      const { service, stripe, payments } = setup();
      quick(service);
      const intent = {
        id: 'pi_new',
        clientSecret: 'pi_new_secret_x',
        status: 'requires_payment_method',
        amountMinor: 10_000,
        currency: 'USD',
      };
      stripe.createPaymentIntent
        .mockRejectedValueOnce(inUse())
        .mockResolvedValue(intent);
      payments.create.mockResolvedValue([
        paymentDoc({ stripePaymentIntentId: 'pi_new' }),
      ]);
      await expect(
        service.create(user, { bookingType: BookingType.Flight, bookingId }),
      ).resolves.toMatchObject({ paymentIntentId: 'pi_new' });
    });
  });

  it('does not tell the user to retry a request Stripe rejects for good (a loud 500, logged)', async () => {
    const { service, stripe, log } = setup();
    stripe.createPaymentIntent.mockRejectedValue(
      new StripeApiError(
        'Amount must be at least $0.50',
        400,
        'amount_too_small',
      ),
    );
    const err = await service
      .create(user, { bookingType: BookingType.Flight, bookingId })
      .catch((e: unknown) => e);
    // An explicit 500 whose message never repeats Stripe's text to the client.
    expect(err).toMatchObject({ code: 'INTERNAL_ERROR' });
    expect((err as AppException).getStatus()).toBe(500);
    expect((err as Error).message).not.toContain('0.50');
    expect(log.error).toHaveBeenCalledWith(
      expect.stringContaining('amount_too_small'),
    );
  });

  it('does not cancel a PaymentIntent whose record could not be saved: nobody holds its secret, and the next attempt reuses it under the same key', async () => {
    const { service, stripe, payments } = setup();
    stripe.createPaymentIntent.mockResolvedValue({
      id: 'pi_orphan',
      clientSecret: 'pi_orphan_secret_x',
      status: 'requires_payment_method',
      amountMinor: 10_000,
      currency: 'USD',
    });
    payments.create.mockRejectedValue(new Error('db down'));
    await expect(
      service.create(user, { bookingType: BookingType.Flight, bookingId }),
    ).rejects.toThrow('db down');
    expect(stripe.cancelPaymentIntent).not.toHaveBeenCalled();
  });

  it('refuses a malformed event with 400 even when correctly signed', async () => {
    const { service } = setup();
    const body = Buffer.from('{"type":"payment_intent.succeeded"}');
    await expect(
      service.handleWebhook(body, signStripePayload(body, SECRET)),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(service.handleWebhook(undefined, 'x')).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  });

  describe('Session 4 V&V gaps', () => {
    it('EH-3: answers 503 instead of an unpayable 201 when Stripe cannot hand back the open payment secret', async () => {
      const { service, stripe, payments } = setup();
      payments.findOne.mockReturnValue(exec(paymentDoc()));
      stripe.retrievePaymentIntent.mockRejectedValue(
        new StripeApiError('down', 502, 'network_error'),
      );
      await expect(
        service.create(user, { bookingType: BookingType.Flight, bookingId }),
      ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    });

    it('EH-3: a retry of a payment still awaiting the card answers 503 when Stripe is down, not a 200 without a secret', async () => {
      const { service, stripe, payments } = setup();
      const open = paymentDoc();
      payments.findById.mockReturnValue(exec(open) as never);
      stripe.retrievePaymentIntent.mockRejectedValue(
        new StripeApiError('down', 503, 'api_error'),
      );
      await expect(service.retry(user, open.id)).rejects.toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
      });
    });

    it('EH-6: a rejected retry names the payment in the log and does not say the payment "could not be started"', async () => {
      const { service, stripe, payments, log } = setup();
      const failed = paymentDoc({ status: PaymentStatus.Failed });
      payments.findById.mockReturnValue(exec(failed) as never);
      stripe.retrievePaymentIntent.mockRejectedValue(
        new StripeApiError('Invalid API Key provided', 401, null),
      );
      const err = await service.retry(user, failed.id).catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'INTERNAL_ERROR' });
      expect((err as Error).message).not.toContain('started');
      expect(log.error).toHaveBeenCalledWith(
        expect.stringContaining(failed.id),
      );
    });

    it('EH-5: logs a rejected webhook signature, so a wrong STRIPE_WEBHOOK_SECRET is visible', async () => {
      const { service, log } = setup();
      const body = Buffer.from('{}');
      await expect(
        service.handleWebhook(body, 't=1,v1=00'),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      expect(log.warn).toHaveBeenCalledWith(
        expect.stringContaining('signature'),
      );
    });
  });

  describe('cancelExpiredIntents', () => {
    const payment = (pi: string) => ({
      checkAttempts: 0,
      _id: new Types.ObjectId(),
      id: new Types.ObjectId().toHexString(),
      stripePaymentIntentId: pi,
      status: PaymentStatus.RequiresPayment,
    });

    it('cancels each expired intent; one failure is logged and does not stop the others', async () => {
      const { service, stripe, log } = setup([
        payment('pi_a'),
        payment('pi_b'),
      ]);
      stripe.cancelPaymentIntent
        .mockRejectedValueOnce(new StripeApiError('boom', 500, null))
        .mockResolvedValueOnce({ status: 'canceled' });
      await expect(service.cancelExpiredIntents()).resolves.toBe(1);
      expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('boom'));
    });

    it('backs off a payment Stripe reports as processing, so it never blocks the batch', async () => {
      const { service, stripe, payments, log } = setup([payment('pi_c')]);
      stripe.cancelPaymentIntent.mockRejectedValue(
        new StripeApiError(
          'processing',
          400,
          'payment_intent_unexpected_state',
        ),
      );
      stripe.retrievePaymentIntent.mockResolvedValue({ status: 'processing' });
      await expect(service.cancelExpiredIntents()).resolves.toBe(0);
      expect(payments.updateOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ $inc: { checkAttempts: 1 } }),
      );
      expect(log.warn).toHaveBeenCalledWith(
        expect.stringContaining('processing'),
      );
    });

    it('closes a payment whose PaymentIntent Stripe no longer has', async () => {
      const { service, stripe, log } = setup([payment('pi_gone')]);
      stripe.cancelPaymentIntent.mockRejectedValue(
        new StripeApiError('No such payment_intent', 404, 'resource_missing'),
      );
      await expect(service.cancelExpiredIntents()).resolves.toBe(1);
      expect(log.error).toHaveBeenCalledWith(
        expect.stringContaining('pi_gone'),
      );
    });

    it('logs a Stripe rejection a retry cannot fix (e.g. a revoked key) as an error, not a warning', async () => {
      const { service, stripe, log } = setup([payment('pi_key')]);
      stripe.cancelPaymentIntent.mockRejectedValue(
        new StripeApiError('Invalid API Key provided', 401, null),
      );
      await expect(service.cancelExpiredIntents()).resolves.toBe(0);
      expect(log.error).toHaveBeenCalledWith(expect.stringContaining('pi_key'));
    });

    it('EH-4: logs a capture it could not apply as an error with the stack, not a bare warning', async () => {
      const { service, stripe, log } = setup([payment('pi_paid')]);
      stripe.cancelPaymentIntent.mockResolvedValue({ status: 'succeeded' });
      (service as unknown as { onSucceeded: () => Promise<void> }).onSucceeded =
        () => Promise.reject(new Error('2 of its 3 nights could be booked'));
      await expect(service.cancelExpiredIntents()).resolves.toBe(0);
      expect(log.error).toHaveBeenCalledWith(
        expect.stringContaining('pi_paid'),
        expect.stringContaining('2 of its 3 nights'),
      );
    });

    it('records an intent that was already cancelled at Stripe', async () => {
      const { service, stripe } = setup([payment('pi_d')]);
      stripe.cancelPaymentIntent.mockRejectedValue(
        new StripeApiError('canceled', 400, 'payment_intent_unexpected_state'),
      );
      stripe.retrievePaymentIntent.mockResolvedValue({ status: 'canceled' });
      await expect(service.cancelExpiredIntents()).resolves.toBe(1);
    });
  });
});

describe('PaymentsService: ACC-15 deactivated provider', () => {
  const dto = { bookingType: BookingType.Flight, bookingId };

  it('refuses to create a payment for a booking whose airline was deactivated: 409 PROVIDER_INACTIVE, no PaymentIntent', async () => {
    const { service, stripe, airlines } = setup();
    airlines.findMany.mockResolvedValue([
      { id: 'a1', name: 'Air', isActive: false },
    ]);
    const err = await service.create(user, dto).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'PROVIDER_INACTIVE' });
    expect((err as AppException).getStatus()).toBe(409);
    expect(stripe.createPaymentIntent).not.toHaveBeenCalled();
  });

  it('refuses when any one airline of a connecting booking is inactive, and a deactivated hotel on a hotel booking', async () => {
    const multi = setup();
    multi.providers.providersOf.mockResolvedValue({
      providerType: 'AIRLINE',
      providerIds: ['a1', 'a2'],
    });
    multi.airlines.findMany.mockResolvedValue([
      { id: 'a1', name: 'Air', isActive: true },
      { id: 'a2', name: 'Two', isActive: false },
    ]);
    await expect(multi.service.create(user, dto)).rejects.toMatchObject({
      code: 'PROVIDER_INACTIVE',
    });
    expect(multi.airlines.findMany).toHaveBeenCalledWith(['a1', 'a2']);

    const hotel = setup();
    hotel.flights.getPayable.mockResolvedValue(
      snapshot({ bookingType: BookingType.Hotel }),
    );
    hotel.providers.providersOf.mockResolvedValue({
      providerType: 'HOTEL',
      providerIds: ['h1'],
    });
    hotel.hotelStatus.findMany.mockResolvedValue([
      { id: 'h1', name: 'Inn', isActive: false },
    ]);
    // The hotel contract is the second payable (a stub here), so route the type to the flights stub.
    (hotel.service as unknown as { hotels: unknown }).hotels = hotel.flights;
    await expect(
      hotel.service.create(user, {
        bookingType: BookingType.Hotel,
        bookingId,
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_INACTIVE' });
    expect(hotel.airlines.findMany).not.toHaveBeenCalled();
  });

  it('still creates the payment while every provider is active', async () => {
    const { service, stripe, payments } = setup();
    stripe.createPaymentIntent.mockResolvedValue({
      id: 'pi_ok',
      clientSecret: 'pi_ok_secret',
      status: 'requires_payment_method',
    });
    payments.create.mockResolvedValue([paymentDoc()]);
    await service.create(user, dto);
    expect(stripe.createPaymentIntent).toHaveBeenCalledTimes(1);
  });

  it('refuses a retry once the provider was deactivated', async () => {
    const { service, stripe, payments, airlines } = setup();
    payments.findById.mockReturnValue(
      exec(paymentDoc({ status: PaymentStatus.Failed })) as never,
    );
    airlines.findMany.mockResolvedValue([
      { id: 'a1', name: 'Air', isActive: false },
    ]);
    await expect(
      service.retry(user, new Types.ObjectId().toHexString()),
    ).rejects.toMatchObject({ code: 'PROVIDER_INACTIVE' });
    expect(stripe.retrievePaymentIntent).not.toHaveBeenCalled();
  });

  it('a succeeded webhook for a deactivated provider records the late refund instead of confirming', async () => {
    const { service, payments, refunds, airlines, flights } = setup();
    airlines.findMany.mockResolvedValue([
      { id: 'a1', name: 'Air', isActive: false },
    ]);
    const doc = paymentDoc();
    payments.findOne.mockReturnValue({
      session: () => exec(doc),
    } as never);
    const markConfirmed = jest.fn();
    (flights as Record<string, unknown>).markConfirmed = markConfirmed;
    const inTransaction = jest
      .spyOn(
        service as unknown as {
          inTransaction: (e: unknown, w: (s: unknown) => unknown) => unknown;
        },
        'inTransaction',
      )
      .mockImplementation((_e, work) => work({}));
    const event = {
      id: 'evt_1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_open', amount: 10_000, currency: 'usd' } },
    };
    await (
      service as unknown as { onSucceeded: (e: unknown) => Promise<void> }
    ).onSucceeded(event);
    expect(inTransaction).toHaveBeenCalled();
    expect(markConfirmed).not.toHaveBeenCalled();
    expect(refunds.recordLateRefund).toHaveBeenCalledWith(doc, {});
    expect(refunds.sendLateRefund).toHaveBeenCalledWith(doc._id);
  });
});

describe('PaymentsService.cancelOpenIntentForBooking (PAY-01)', () => {
  const findOpen = (
    payments: ReturnType<typeof setup>['payments'],
    docs: unknown[],
  ) => {
    payments.find.mockReturnValue(exec(docs) as never);
  };

  it('cancels the open PaymentIntent at Stripe and closes the payment', async () => {
    const { service, stripe, payments } = setup();
    const doc = paymentDoc();
    findOpen(payments, [doc]);
    stripe.cancelPaymentIntent.mockResolvedValue({ status: 'canceled' });
    await service.cancelOpenIntentForBooking(BookingType.Flight, bookingId);
    expect(stripe.cancelPaymentIntent).toHaveBeenCalledWith('pi_open');
    expect(payments.updateOne).toHaveBeenCalledWith(
      { _id: doc._id, status: { $in: expect.any(Array) as unknown } },
      { $set: { status: PaymentStatus.Canceled } },
    );
  });

  it('is idempotent: nothing open means no Stripe call, and an already-cancelled intent just closes the payment', async () => {
    const { service, stripe, payments } = setup();
    findOpen(payments, []);
    await service.cancelOpenIntentForBooking(BookingType.Flight, bookingId);
    expect(stripe.cancelPaymentIntent).not.toHaveBeenCalled();

    findOpen(payments, [paymentDoc()]);
    stripe.cancelPaymentIntent.mockRejectedValue(
      new StripeApiError('gone', 404, 'resource_missing'),
    );
    await service.cancelOpenIntentForBooking(BookingType.Flight, bookingId);
    expect(payments.updateOne).toHaveBeenCalledTimes(1);
  });

  it('never throws: a Stripe failure is logged and the payment stays open for the expiry job', async () => {
    const { service, stripe, payments, log } = setup();
    findOpen(payments, [paymentDoc()]);
    stripe.cancelPaymentIntent.mockRejectedValue(
      new StripeApiError('down', 503, 'network_error'),
    );
    await expect(
      service.cancelOpenIntentForBooking(BookingType.Flight, bookingId),
    ).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalledWith(
      expect.stringContaining('expiry job'),
      expect.any(String),
    );
    expect(payments.updateOne).not.toHaveBeenCalled();
  });

  it('ignores a malformed booking id without touching the database or Stripe', async () => {
    const { service, stripe, payments } = setup();
    await service.cancelOpenIntentForBooking(BookingType.Flight, 'nope');
    expect(payments.find).not.toHaveBeenCalled();
    expect(stripe.cancelPaymentIntent).not.toHaveBeenCalled();
  });

  it('applies a capture Stripe already made as the succeeded webhook would (it is then refunded)', async () => {
    const { service, stripe, payments } = setup();
    findOpen(payments, [paymentDoc()]);
    stripe.cancelPaymentIntent.mockResolvedValue({ status: 'succeeded' });
    const onSucceeded = jest.fn().mockResolvedValue(undefined);
    (service as unknown as { onSucceeded: unknown }).onSucceeded = onSucceeded;
    await service.cancelOpenIntentForBooking(BookingType.Flight, bookingId);
    expect(onSucceeded).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'payment_intent.succeeded' }),
    );
  });
});

describe('PaymentsService: paid inside the hold (PAY-01)', () => {
  const HOLD_END = new Date('2027-11-01T08:10:00Z');
  const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

  /** onSucceeded run for one event, the booking contract mocked. */
  async function succeed(confirm: jest.Mock, created: number | undefined) {
    const ctx = setup();
    const doc = paymentDoc({ holdEndsAt: HOLD_END });
    ctx.payments.findOne.mockReturnValue({ session: () => exec(doc) } as never);
    (ctx.flights as Record<string, unknown>).markConfirmed = confirm;
    jest
      .spyOn(
        ctx.service as unknown as {
          inTransaction: (e: unknown, w: (s: unknown) => unknown) => unknown;
        },
        'inTransaction',
      )
      .mockImplementation((_e, work) => work({}));
    await (
      ctx.service as unknown as { onSucceeded: (e: unknown) => Promise<void> }
    ).onSucceeded({
      id: 'evt_1',
      type: 'payment_intent.succeeded',
      created,
      data: { object: { id: 'pi_open', amount: 10_000, currency: 'usd' } },
    });
    return { ...ctx, doc };
  }

  it('passes the event time as paidAt, so a webhook processed after the hold end still confirms', async () => {
    const created = seconds(new Date(HOLD_END.getTime() - 30_000));
    const confirm = jest.fn().mockResolvedValue(undefined);
    const { refunds, payments } = await succeed(confirm, created);
    expect(confirm).toHaveBeenCalledWith(
      bookingId,
      expect.objectContaining({ paidAt: new Date(created * 1000) }),
      {},
    );
    expect(refunds.recordLateRefund).not.toHaveBeenCalled();
    expect(payments.updateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({
          status: PaymentStatus.Succeeded,
          paidAt: new Date(created * 1000),
        }),
      }),
      expect.anything(),
    );
  });

  it.each([
    ['the expiry already released the booking', 'HOLD_EXPIRED'],
    ['the payment succeeded after the hold end', 'HOLD_EXPIRED'],
    ['the booking is no longer Pending Payment', 'INVALID_STATE_TRANSITION'],
  ])('refunds in full when %s', async (_name, code) => {
    const confirm = jest
      .fn()
      .mockRejectedValue(
        new AppException(409, code as never, 'cannot be confirmed'),
      );
    const { refunds, doc } = await succeed(
      confirm,
      seconds(new Date(HOLD_END.getTime() + 5000)),
    );
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(refunds.recordLateRefund).toHaveBeenCalledWith(doc, {});
    expect(refunds.sendLateRefund).toHaveBeenCalledWith(doc._id);
  });

  it('expiry job: a PaymentIntent that already succeeded is confirmed with its success time, not cancelled', async () => {
    const paidAt = new Date(HOLD_END.getTime() - 20_000);
    const ctx = setup([
      paymentDoc({ holdEndsAt: HOLD_END, stripePaymentIntentId: 'pi_late' }),
    ]);
    ctx.stripe.cancelPaymentIntent.mockRejectedValue(
      new StripeApiError(
        'already succeeded',
        400,
        'payment_intent_unexpected_state',
      ),
    );
    ctx.stripe.retrievePaymentIntent.mockResolvedValue({
      status: 'succeeded',
      succeededAt: paidAt,
    });
    const onSucceeded = jest.fn().mockResolvedValue(undefined);
    (ctx.service as unknown as { onSucceeded: unknown }).onSucceeded =
      onSucceeded;
    await expect(ctx.service.cancelExpiredIntents()).resolves.toBe(0);
    expect(onSucceeded).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'payment_intent.succeeded',
        created: seconds(paidAt),
      }),
    );
    // Never marked CANCELED.
    expect(ctx.payments.updateOne).not.toHaveBeenCalled();
  });
});

describe('PaymentsService: PAY-01 publishable key from the same account', () => {
  const body = { bookingType: BookingType.Flight, bookingId };
  const intent = {
    id: 'pi_new',
    clientSecret: 'pi_new_secret_x',
    status: 'requires_payment_method',
    amountMinor: 10_000,
    currency: 'USD',
  };

  it('returns the configured publishableKey next to the client secret', async () => {
    const { service, stripe, payments } = setup([], 'pk_test_51AbCdEfGh');
    stripe.createPaymentIntent.mockResolvedValue(intent);
    payments.create.mockResolvedValue([paymentDoc()]);
    await expect(service.create(user, body)).resolves.toMatchObject({
      clientSecret: 'pi_new_secret_x',
      publishableKey: 'pk_test_51AbCdEfGh',
    });
  });

  it('leaves publishableKey out when none is configured (the frontend falls back to its env key)', async () => {
    const { service, stripe, payments } = setup();
    stripe.createPaymentIntent.mockResolvedValue(intent);
    payments.create.mockResolvedValue([paymentDoc()]);
    const dto = await service.create(user, body);
    expect(dto.clientSecret).toBe('pi_new_secret_x');
    expect(dto).not.toHaveProperty('publishableKey');
  });

  it('refuses to create a PaymentIntent while the keys are known to mismatch (503 PAYMENT_MISCONFIGURED)', async () => {
    const { service, stripe, keyCheck } = setup([], 'pk_test_51AbCdEfGh');
    keyCheck.assertConfigured.mockImplementation(() => {
      throw new AppException(503, 'PAYMENT_MISCONFIGURED', 'keys differ');
    });
    await expect(service.create(user, body)).rejects.toMatchObject({
      code: 'PAYMENT_MISCONFIGURED',
    });
    expect(stripe.createPaymentIntent).not.toHaveBeenCalled();
  });
});
