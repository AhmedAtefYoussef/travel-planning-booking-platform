import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const GET = vi.fn();
vi.mock('@/shared/api/server', () => ({
  serverApi: async () => ({ GET }),
}));

const { loadMyItinerary, loadMyItineraries } =
  await import('./itineraries.server');
const { UNREACHABLE } = await import('../model/load-result');

const reply = (status: number, data?: unknown, error?: unknown) => ({
  data,
  error,
  response: new Response(null, { status }),
});

describe('loadMyItinerary (ACC-11)', () => {
  beforeEach(() => {
    GET.mockReset();
  });

  it('returns the itinerary on 200', async () => {
    GET.mockResolvedValue(reply(200, { id: 'it-200' }));
    await expect(loadMyItinerary('it-200')).resolves.toEqual({
      ok: true,
      data: { id: 'it-200' },
    });
  });

  it.each<[number]>([[400], [403], [404]])(
    'maps %i to not found',
    async (status) => {
      GET.mockResolvedValue(
        reply(status, undefined, {
          statusCode: status,
          code: 'FORBIDDEN',
          message: 'Not your itinerary',
          error: 'x',
          path: '',
          timestamp: '',
        }),
      );
      await expect(loadMyItinerary(`it-${status}`)).resolves.toMatchObject({
        ok: false,
        notFound: true,
      });
    },
  );

  it('keeps a 500 as an error page, not not-found', async () => {
    GET.mockResolvedValue(reply(500));
    await expect(loadMyItinerary('it-500')).resolves.toEqual({
      ok: false,
      notFound: false,
      reason: 'Something went wrong. Please try again.',
    });
  });

  it('reports the service as unreachable when the request throws', async () => {
    GET.mockImplementation(async () => {
      throw new TypeError('fetch failed');
    });
    const result = await loadMyItinerary('it-throw');
    expect(result).toEqual({
      ok: false,
      notFound: false,
      reason: UNREACHABLE,
    });
  });
});

describe('loadMyItineraries', () => {
  beforeEach(() => {
    GET.mockReset();
  });

  it('normalises the page on 200', async () => {
    GET.mockResolvedValue(
      reply(200, { page: 1, limit: 10, total: 0, totalPages: 0 }),
    );
    await expect(loadMyItineraries(1)).resolves.toEqual({
      ok: true,
      data: { page: 1, limit: 10, total: 0, totalPages: 0, items: [] },
    });
  });

  it('reports a thrown request as unreachable', async () => {
    GET.mockImplementation(async () => {
      throw new TypeError('fetch failed');
    });
    const result = await loadMyItineraries(1);
    expect(result).toMatchObject({ ok: false, reason: UNREACHABLE });
  });
});
