import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
  api: { GET: vi.fn(), PATCH: vi.fn() },
}));
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  api,
}));

import { ApiError } from '@/shared/api/errors';
import { attachItinerary, listMyItineraries } from './editor-api';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const ITINERARY = '64b7f0c2a1b2c3d4e5f60aaa';
const ok = (data: unknown) => ({
  data,
  response: new Response(null, { status: 200 }),
});

beforeEach(() => {
  api.GET.mockReset();
  api.PATCH.mockReset();
});

describe('BLG-13 attachItinerary', () => {
  it('PATCHes the itinerary id, or null to detach', async () => {
    api.PATCH.mockResolvedValue(ok({ id: ID }));
    await attachItinerary(ID, ITINERARY);
    expect(api.PATCH).toHaveBeenLastCalledWith('/api/posts/{id}/itinerary', {
      params: { path: { id: ID } },
      body: { itineraryId: ITINERARY },
    });
    await attachItinerary(ID, null);
    expect(api.PATCH).toHaveBeenLastCalledWith('/api/posts/{id}/itinerary', {
      params: { path: { id: ID } },
      body: { itineraryId: null },
    });
  });

  it('throws the API error (an itinerary that is not theirs is 404)', async () => {
    api.PATCH.mockResolvedValue({
      error: {
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Itinerary not found',
      },
      response: new Response(null, { status: 404 }),
    });
    await expect(attachItinerary(ID, ITINERARY)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});

describe('BLG-13 listMyItineraries', () => {
  it('asks ITN-03 for the page and returns the envelope', async () => {
    api.GET.mockResolvedValue(
      ok({
        items: [{ id: ITINERARY }],
        page: 2,
        limit: 10,
        total: 11,
        totalPages: 2,
      }),
    );
    const result = await listMyItineraries(2);
    expect(api.GET).toHaveBeenCalledWith('/api/itineraries', {
      params: { query: { page: 2 } },
    });
    expect(result.items).toHaveLength(1);
    expect(result.totalPages).toBe(2);
  });
});
