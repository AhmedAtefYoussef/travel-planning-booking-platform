import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { reportContent } from './report-api';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/refresh', () => ({ refreshSession: refresh }));
const client = vi.hoisted(() => ({ POST: vi.fn() }));
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  api: client,
}));

describe('reportContent (GEN-09)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reports a review or itinerary and turns API errors into ApiError', async () => {
    client.POST.mockReturnValueOnce(
      Promise.resolve({
        data: { id: 'r1' },
        error: undefined,
        response: new Response(null, { status: 201 }),
      }),
    );
    await reportContent('REVIEW', 'v1', 'Spam');
    expect(client.POST).toHaveBeenCalledWith('/api/reports', {
      body: { targetType: 'REVIEW', targetId: 'v1', reason: 'Spam' },
    });
    client.POST.mockReturnValueOnce(
      Promise.resolve({
        data: undefined,
        error: {
          statusCode: 409,
          code: 'REPORT_ALREADY_FILED',
          message: 'Already reported',
        },
        response: new Response(null, { status: 409 }),
      }),
    );
    await expect(
      reportContent('ITINERARY', 'i1', 'Spam'),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
