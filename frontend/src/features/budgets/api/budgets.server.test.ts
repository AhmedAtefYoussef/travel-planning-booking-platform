import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { loadBudgetSummary, loadCurrencies } from './budgets.server';

vi.mock('server-only', () => ({}));
const GET = vi.fn();
vi.mock('@/shared/api/server', () => ({ serverApi: async () => ({ GET }) }));

const reply = (status: number, body: unknown) => ({
  data: status < 400 ? body : undefined,
  error: status < 400 ? undefined : body,
  response: new Response(null, { status }),
});

beforeEach(() => GET.mockReset());

describe('loadBudgetSummary (ITN-14, ITN-18)', () => {
  it('asks for the chosen currency and returns the summary', async () => {
    GET.mockResolvedValue(reply(200, { currency: 'EUR', totalMinor: 100 }));
    await expect(loadBudgetSummary('it1', 'EUR')).resolves.toMatchObject({
      currency: 'EUR',
    });
    expect(GET).toHaveBeenCalledWith('/api/itineraries/{id}/budget-summary', {
      params: { path: { id: 'it1' }, query: { currency: 'EUR' } },
    });
  });

  it('sends no currency when none was chosen (the API uses the preferred one)', async () => {
    GET.mockResolvedValue(reply(200, { currency: 'USD', totalMinor: 0 }));
    await loadBudgetSummary('it1');
    expect(GET.mock.calls[0][1].params.query).toEqual({});
  });

  it.each([
    [404, 'NOT_FOUND'],
    [400, 'INVALID_ID'],
  ])('treats HTTP %i %s as "not found"', async (status, code) => {
    GET.mockResolvedValue(
      reply(status, { statusCode: status, code, message: 'x' }),
    );
    await expect(loadBudgetSummary('it1')).resolves.toBeNull();
  });

  it('throws other failures, such as no cached exchange rate, for the error boundary', async () => {
    GET.mockResolvedValue(
      reply(503, {
        statusCode: 503,
        code: 'EXCHANGE_RATE_UNAVAILABLE',
        message: 'No exchange rate yet',
      }),
    );
    const failure = loadBudgetSummary('it1');
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ status: 503 });
  });
});

describe('loadCurrencies (GEN-12)', () => {
  it('reads every page of the currency list', async () => {
    GET.mockResolvedValueOnce(
      reply(200, { items: [{ code: 'EGP' }], page: 1, totalPages: 2 }),
    ).mockResolvedValueOnce(
      reply(200, { items: [{ code: 'USD' }], page: 2, totalPages: 2 }),
    );
    await expect(loadCurrencies()).resolves.toEqual([
      { code: 'EGP' },
      { code: 'USD' },
    ]);
    expect(GET).toHaveBeenCalledTimes(2);
  });
});
