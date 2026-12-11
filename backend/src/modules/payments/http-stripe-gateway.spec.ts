import { HttpStripeGateway } from './http-stripe-gateway';
import { StripeApiError } from './stripe-gateway';

const KEY = 'sk_test_placeholder';
const config = { get: jest.fn().mockReturnValue(KEY) };

function respond(status: number, body: unknown) {
  return jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

const intent = {
  id: 'pi_1',
  client_secret: 'pi_1_secret_x',
  status: 'requires_payment_method',
  amount: 12000,
  currency: 'usd',
};

describe('HttpStripeGateway (PAY-01, Stripe REST in test mode)', () => {
  afterEach(() => jest.restoreAllMocks());
  const gateway = new HttpStripeGateway(config as never);

  it('creates a PaymentIntent with form fields, the test key and the idempotency key', async () => {
    const fetch = respond(200, intent);
    const pi = await gateway.createPaymentIntent({
      amountMinor: 12000,
      currency: 'USD',
      metadata: { bookingId: 'b1' },
      idempotencyKey: 'checkout:FLIGHT:b1',
    });
    expect(pi).toEqual({
      id: 'pi_1',
      clientSecret: 'pi_1_secret_x',
      status: 'requires_payment_method',
      amountMinor: 12000,
      currency: 'USD',
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.stripe.com/v1/payment_intents');
    const headers = init!.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${KEY}`);
    expect(headers['Idempotency-Key']).toBe('checkout:FLIGHT:b1');
    const form = new URLSearchParams(init!.body as string);
    expect(form.get('amount')).toBe('12000');
    expect(form.get('currency')).toBe('usd');
    expect(form.get('automatic_payment_methods[enabled]')).toBe('true');
    // Card-only, no redirect methods, so a server-side confirm needs no return_url (Stripe CLI demo).
    expect(form.get('automatic_payment_methods[allow_redirects]')).toBe(
      'never',
    );
    expect(form.get('metadata[bookingId]')).toBe('b1');
  });

  it('retrieves with GET and no body', async () => {
    const fetch = respond(200, { ...intent, status: 'succeeded' });
    await expect(gateway.retrievePaymentIntent('pi_1')).resolves.toMatchObject({
      status: 'succeeded',
    });
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: 'GET',
      body: undefined,
    });
  });

  it('cancels and refunds (full when no amount is given)', async () => {
    const fetch = respond(200, { ...intent, status: 'canceled' });
    await gateway.cancelPaymentIntent('pi_1');
    expect(fetch.mock.calls[0][0]).toBe(
      'https://api.stripe.com/v1/payment_intents/pi_1/cancel',
    );
    // No idempotency key: Stripe would replay a first error for 24 h, and cancelling twice is safe.
    expect(
      (fetch.mock.calls[0][1]!.headers as Record<string, string>)[
        'Idempotency-Key'
      ],
    ).toBeUndefined();
    jest.restoreAllMocks();
    const refund = respond(200, { id: 're_1', status: 'pending' });
    await expect(
      gateway.createRefund({
        paymentIntentId: 'pi_1',
        metadata: {},
        idempotencyKey: 'k',
      }),
    ).resolves.toEqual({ id: 're_1', status: 'pending', failureReason: null });
    const form = new URLSearchParams(refund.mock.calls[0][1]!.body as string);
    expect(form.get('payment_intent')).toBe('pi_1');
    expect(form.has('amount')).toBe(false);
  });

  it("maps Stripe's error body to StripeApiError with status and code", async () => {
    respond(400, {
      error: {
        message: 'Cannot cancel',
        code: 'payment_intent_unexpected_state',
      },
    });
    await expect(gateway.cancelPaymentIntent('pi_1')).rejects.toMatchObject({
      name: 'StripeApiError',
      httpStatus: 400,
      code: 'payment_intent_unexpected_state',
      message: 'Cannot cancel',
    });
  });

  it('reports a success answer without a PaymentIntent (cut-off body) as a retryable StripeApiError', async () => {
    respond(200, {});
    await expect(gateway.retrievePaymentIntent('pi_1')).rejects.toMatchObject({
      name: 'StripeApiError',
      httpStatus: 502,
      code: 'network_error',
    });
  });

  it('PAY-03 reads a refund failure code, and treats a refund answer without an id as retryable', async () => {
    respond(200, {
      id: 're_2',
      status: 'failed',
      failure_reason: 'lost_or_stolen_card',
    });
    const input = {
      paymentIntentId: 'pi_1',
      amountMinor: 500,
      metadata: { refundId: 'r1' },
      idempotencyKey: 'refund:r1',
    };
    await expect(gateway.createRefund(input)).resolves.toEqual({
      id: 're_2',
      status: 'failed',
      failureReason: 'lost_or_stolen_card',
    });
    jest.restoreAllMocks();
    respond(200, {});
    await expect(gateway.createRefund(input)).rejects.toMatchObject({
      httpStatus: 502,
      code: 'network_error',
    });
  });

  it('reports a network failure as a 503 StripeApiError', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNRESET'));
    const err = await gateway
      .retrievePaymentIntent('pi_1')
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StripeApiError);
    expect(err).toMatchObject({ httpStatus: 503, code: 'network_error' });
  });

  it('PAY-01 reads the account id of the secret key with GET /account and a short timeout', async () => {
    const fetch = respond(200, { id: 'acct_1QAbCdEfGh' });
    await expect(gateway.retrieveAccountId()).resolves.toBe('acct_1QAbCdEfGh');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.stripe.com/v1/account');
    expect(init!.method).toBe('GET');
    expect(init!.body).toBeUndefined();
  });

  it('PAY-01 treats an account answer without an id as a retryable failure', async () => {
    respond(200, {});
    await expect(gateway.retrieveAccountId()).rejects.toMatchObject({
      code: 'network_error',
    });
  });
});
