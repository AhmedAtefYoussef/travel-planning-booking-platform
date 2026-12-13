import { PaymentStatus, type PaymentDocument } from './schemas/payment.schema';
import {
  assertSameAmount,
  parseStripeEvent,
  reconcileEvent,
} from './stripe-event';

const body = (event: unknown): Buffer => Buffer.from(JSON.stringify(event));
const event = (type: string, id: string) => ({
  id: 'evt_1',
  type,
  data: { object: { id } },
});

describe('parseStripeEvent (PAY-01)', () => {
  it('accepts an event that names its PaymentIntent, its refund or neither', () => {
    expect(
      parseStripeEvent(body(event('payment_intent.succeeded', 'pi_1'))).type,
    ).toBe('payment_intent.succeeded');
    expect(parseStripeEvent(body(event('refund.updated', 're_1'))).id).toBe(
      'evt_1',
    );
    expect(parseStripeEvent(body(event('charge.succeeded', 'ch_1'))).id).toBe(
      'evt_1',
    );
  });

  it.each([
    ['not JSON', Buffer.from('nope')],
    ['JSON null', Buffer.from('null')],
    ['no evt_ id', body({ ...event('x.y', 'z'), id: 'foo' })],
    ['no object', body({ id: 'evt_1', type: 'x.y', data: {} })],
    [
      'a PaymentIntent event with a foreign id',
      body(event('payment_intent.canceled', 're_1')),
    ],
    [
      'a refund event with a PaymentIntent id',
      body(event('refund.failed', 'pi_1')),
    ],
  ])('rejects %s as malformed (400)', (_name, raw) => {
    expect(() => parseStripeEvent(raw)).toThrow('Malformed Stripe event');
  });
});

describe('reconcileEvent and assertSameAmount', () => {
  const payment = {
    id: 'p1',
    stripePaymentIntentId: 'pi_1',
    amountMinor: 10_000,
    currency: 'USD',
    status: PaymentStatus.RequiresPayment,
  } as unknown as PaymentDocument;

  it('builds a stable synthetic succeeded event', () => {
    const e = reconcileEvent(payment, new Date(5_000));
    expect(e).toMatchObject({
      id: 'evt_reconcile_pi_1',
      type: 'payment_intent.succeeded',
      created: 5,
    });
    expect(reconcileEvent(payment).created).toBeUndefined();
  });

  it('accepts the recorded amount and currency, in any letter case', () => {
    const e = {
      ...event('payment_intent.succeeded', 'pi_1'),
      data: {
        object: { id: 'pi_1', amount_received: 10_000, currency: 'usd' },
      },
    };
    expect(() => assertSameAmount(e, payment)).not.toThrow();
  });

  it('rejects another amount or currency', () => {
    const wrong = (object: object) => ({
      ...event('payment_intent.succeeded', 'pi_1'),
      data: { object: { id: 'pi_1', ...object } },
    });
    expect(() => assertSameAmount(wrong({ amount: 1 }), payment)).toThrow(
      'expects 10000 USD',
    );
    expect(() =>
      assertSameAmount(wrong({ amount: 10_000, currency: 'eur' }), payment),
    ).toThrow('captured');
  });
});
