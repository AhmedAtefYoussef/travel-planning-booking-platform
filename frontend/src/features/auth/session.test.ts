// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const get = vi.fn();
vi.mock('@/shared/api/server', () => ({
  serverApi: async () => ({ GET: get }),
}));
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock('next/navigation', () => ({
  redirect: (url: string) => redirect(url),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));

import { SessionRateLimitedError, getSession, requireUser } from './session';

const answer = (status: number, data?: unknown) =>
  get.mockResolvedValue({ data, response: { ok: status < 300, status } });

beforeEach(() => {
  get.mockReset();
  redirect.mockClear();
});

describe('GEN-16: the session lookup when the API rate limits', () => {
  it('treats 401 as signed out and 429 as a different thing', async () => {
    answer(401);
    expect(await getSession()).toBeNull();
    answer(429);
    await expect(getSession()).rejects.toBeInstanceOf(SessionRateLimitedError);
  });

  it('requireUser answers a 429 with the "busy" page, not with the refresh page that could sign the visitor out', async () => {
    answer(429);
    await expect(requireUser('/bookings')).rejects.toThrow(
      'NEXT_REDIRECT /busy?next=%2Fbookings',
    );
  });

  it('requireUser still sends a signed-out visitor to the refresh page and other failures stay errors', async () => {
    answer(401);
    await expect(requireUser('/bookings')).rejects.toThrow(
      'NEXT_REDIRECT /session/refresh?next=%2Fbookings',
    );
    answer(500);
    await expect(requireUser('/bookings')).rejects.toThrow(
      'GET /api/auth/me failed with 500',
    );
  });
});
