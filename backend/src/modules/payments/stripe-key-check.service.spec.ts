import { StripeKeyCheckService } from './stripe-key-check.service';
import { StripeApiError } from './stripe-gateway';

const ACCOUNT = 'acct_1QAbCdEfGhIjKlMn';
const PK_SAME = 'pk_test_51QAbCdEfGhIjKlMnXXXXXXXXXXXXXXXXXXXX';
const PK_OTHER = 'pk_test_51ZZzzYyyyXxxxWwwwXXXXXXXXXXXXXXXXXX';

function setup(env: Record<string, string | undefined>) {
  const config = { get: jest.fn((key: string) => env[key]) };
  const stripe = { retrieveAccountId: jest.fn() };
  const service = new StripeKeyCheckService(config as never, stripe as never);
  const log = {
    error: jest
      .spyOn(service['logger'], 'error')
      .mockImplementation(() => undefined),
    warn: jest
      .spyOn(service['logger'], 'warn')
      .mockImplementation(() => undefined),
    log: jest
      .spyOn(service['logger'], 'log')
      .mockImplementation(() => undefined),
  };
  return { service, stripe, log };
}

describe('StripeKeyCheckService (PAY-01 startup key pairing)', () => {
  it('marks matching keys as paired and lets payments through', async () => {
    const { service, stripe } = setup({ STRIPE_PUBLISHABLE_KEY: PK_SAME });
    stripe.retrieveAccountId.mockResolvedValue(ACCOUNT);
    await expect(service.check()).resolves.toBe('paired');
    expect(() => service.assertConfigured()).not.toThrow();
  });

  it('logs an ERROR naming both account prefixes (never a key) and refuses payments on a mismatch', async () => {
    const { service, stripe, log } = setup({
      STRIPE_PUBLISHABLE_KEY: PK_OTHER,
    });
    stripe.retrieveAccountId.mockResolvedValue(ACCOUNT);
    await expect(service.check()).resolves.toBe('mismatch');
    expect(log.error).toHaveBeenCalledTimes(1);
    const message = String(log.error.mock.calls[0][0]);
    expect(message).toContain('acct_1QAb');
    expect(message).toContain('acct_1ZZz');
    expect(message).not.toContain('pk_test');
    expect(message).not.toContain(PK_OTHER);
    let thrown: unknown;
    try {
      service.assertConfigured();
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toMatchObject({ code: 'PAYMENT_MISCONFIGURED' });
    expect((thrown as { getStatus(): number }).getStatus()).toBe(503);
  });

  it('only warns and keeps payments working when Stripe cannot be reached at boot', async () => {
    const { service, stripe, log } = setup({ STRIPE_PUBLISHABLE_KEY: PK_SAME });
    stripe.retrieveAccountId.mockRejectedValue(
      new StripeApiError('offline', 503, 'network_error'),
    );
    await expect(service.check()).resolves.toBe('unchecked');
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.error).not.toHaveBeenCalled();
    expect(() => service.assertConfigured()).not.toThrow();
  });

  it('skips the check (no Stripe call) when no publishable key is configured', async () => {
    const { service, stripe } = setup({});
    await expect(service.check()).resolves.toBe('unchecked');
    expect(stripe.retrieveAccountId).not.toHaveBeenCalled();
  });

  it('does not check at startup in NODE_ENV=test', async () => {
    const { service, stripe } = setup({
      NODE_ENV: 'test',
      STRIPE_PUBLISHABLE_KEY: PK_OTHER,
    });
    await service.onApplicationBootstrap();
    expect(stripe.retrieveAccountId).not.toHaveBeenCalled();
  });

  it('checks once at startup outside tests', async () => {
    const { service, stripe } = setup({
      NODE_ENV: 'development',
      STRIPE_PUBLISHABLE_KEY: PK_OTHER,
    });
    stripe.retrieveAccountId.mockResolvedValue(ACCOUNT);
    await service.onApplicationBootstrap();
    expect(stripe.retrieveAccountId).toHaveBeenCalledTimes(1);
    expect(service.state).toBe('mismatch');
  });
});
