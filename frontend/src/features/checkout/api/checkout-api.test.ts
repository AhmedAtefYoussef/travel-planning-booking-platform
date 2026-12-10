import { afterEach, describe, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/client', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api/client')>(
    '@/shared/api/client',
  );
  return { ...actual, api: { POST: post } };
});

import { PAYMENT_IN_PROGRESS_RETRY_MS, startPayment } from './checkout-api';

const BOOKING = 'a1b2c3d4e5f60718293a4b5c';
const payment = { id: 'p1', status: 'REQUIRES_PAYMENT_METHOD' };

function deferred() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

afterEach(() => post.mockReset());

describe('PAY-01 opening a payment', () => {
  it('sends one request when the payment effect fires twice (StrictMode)', async () => {
    const gate = deferred();
    post.mockReturnValue(gate.promise);
    const first = startPayment('flight', BOOKING);
    const second = startPayment('flight', BOOKING);
    expect(second).toBe(first);
    gate.resolve({ data: payment, response: new Response(null) });
    await expect(first).resolves.toEqual(payment);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('keeps bookings apart and allows a new request once one has finished', async () => {
    post.mockResolvedValue({ data: payment, response: new Response(null) });
    await Promise.all([
      startPayment('flight', BOOKING),
      startPayment('hotel', BOOKING),
    ]);
    expect(post).toHaveBeenCalledTimes(2);
    await startPayment('flight', BOOKING);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('lets a failed request be retried', async () => {
    post.mockRejectedValueOnce(new TypeError('offline'));
    await expect(startPayment('flight', BOOKING)).rejects.toThrow();
    post.mockResolvedValueOnce({ data: payment, response: new Response(null) });
    await expect(startPayment('flight', BOOKING)).resolves.toEqual(payment);
    expect(post).toHaveBeenCalledTimes(2);
  });

  describe('when the API answers 409 PAYMENT_IN_PROGRESS', () => {
    const busy = {
      error: {
        statusCode: 409,
        code: 'PAYMENT_IN_PROGRESS',
        message: 'A payment is already being created.',
        fieldErrors: [],
      },
      response: new Response(null, { status: 409 }),
    };

    it('asks once more after a second and returns that payment', async () => {
      vi.useFakeTimers();
      try {
        post.mockResolvedValueOnce(busy);
        post.mockResolvedValueOnce({
          data: payment,
          response: new Response(null),
        });
        const result = startPayment('flight', BOOKING);
        await vi.advanceTimersByTimeAsync(PAYMENT_IN_PROGRESS_RETRY_MS - 1);
        expect(post).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        await expect(result).resolves.toEqual(payment);
        expect(post).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('gives up after one retry and shows the error', async () => {
      vi.useFakeTimers();
      try {
        post.mockResolvedValue(busy);
        const result = startPayment('flight', BOOKING);
        const assertion = expect(result).rejects.toMatchObject({
          code: 'PAYMENT_IN_PROGRESS',
        });
        await vi.advanceTimersByTimeAsync(PAYMENT_IN_PROGRESS_RETRY_MS);
        await assertion;
        expect(post).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not retry other errors', async () => {
      post.mockResolvedValue({
        error: {
          statusCode: 409,
          code: 'HOLD_EXPIRED',
          message: 'expired',
          fieldErrors: [],
        },
        response: new Response(null, { status: 409 }),
      });
      await expect(startPayment('flight', BOOKING)).rejects.toMatchObject({
        code: 'HOLD_EXPIRED',
      });
      expect(post).toHaveBeenCalledTimes(1);
    });
  });
});
