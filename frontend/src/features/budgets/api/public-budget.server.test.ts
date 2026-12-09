import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock('@/shared/config/env', () => ({
  readServerEnv: () => ({ BACKEND_URL: 'http://api.test' }),
}));
vi.mock('@/features/itineraries/server', () => ({
  PUBLIC_CACHE_LIFE: { stale: 60, revalidate: 60, expire: 3600 },
  publicItineraryTag: (id: string) => `itinerary-${id}`,
}));
const GET = vi.hoisted(() => vi.fn());
vi.mock('openapi-fetch', () => ({ default: () => ({ GET }) }));

import { cacheTag } from 'next/cache';
import {
  getPublicBudgetSummary,
  loadPublicCurrencies,
} from './public-budget.server';

beforeEach(() => GET.mockReset());

describe('getPublicBudgetSummary (ITN-18, ITN-21)', () => {
  it('reads the public route without cookies and tags it with the itinerary', async () => {
    GET.mockResolvedValue({
      data: { currency: 'USD', totalMinor: 100 },
      response: new Response(null, { status: 200 }),
    });
    await expect(getPublicBudgetSummary('it1')).resolves.toMatchObject({
      currency: 'USD',
    });
    expect(GET).toHaveBeenCalledWith(
      '/api/itineraries/public/{id}/budget-summary',
      { params: { path: { id: 'it1' }, query: {} } },
    );
    expect(cacheTag).toHaveBeenCalledWith('itinerary-it1');
  });

  it('throws on any failure, so nothing wrong is cached', async () => {
    GET.mockResolvedValue({
      error: {},
      response: new Response(null, { status: 503 }),
    });
    await expect(getPublicBudgetSummary('it1')).rejects.toThrow(/503/);
  });
});

describe('loadPublicCurrencies', () => {
  it('reads every page', async () => {
    GET.mockResolvedValueOnce({
      data: { items: [{ code: 'USD' }], totalPages: 2 },
      response: new Response(null, { status: 200 }),
    }).mockResolvedValueOnce({
      data: { items: [{ code: 'EUR' }], totalPages: 2 },
      response: new Response(null, { status: 200 }),
    });
    await expect(loadPublicCurrencies()).resolves.toEqual([
      { code: 'USD' },
      { code: 'EUR' },
    ]);
  });

  it('throws when a page fails', async () => {
    GET.mockResolvedValue({ response: new Response(null, { status: 500 }) });
    await expect(loadPublicCurrencies()).rejects.toThrow();
  });
});
