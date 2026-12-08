import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { getPublishedPost, listPosts } from './posts.server';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

const ID = '64b7f0c2a1b2c3d4e5f60718';

function respond(status: number, body: unknown) {
  const fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function failNetwork() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('fetch failed');
    }),
  );
}

const requestedUrl = (fetch: ReturnType<typeof respond>) =>
  (fetch.mock.calls[0] as unknown as [Request])[0].url;

afterEach(() => vi.unstubAllGlobals());

describe('getPublishedPost (BLG-02)', () => {
  it('returns the post and asks for it by id', async () => {
    const fetch = respond(200, { id: ID, title: 'A week in Cairo' });
    await expect(getPublishedPost(ID)).resolves.toMatchObject({ id: ID });
    expect(requestedUrl(fetch)).toContain(`/api/posts/${ID}`);
  });

  it.each([404, 400])(
    'treats HTTP %i as "not found" (a draft, hidden post or bad id)',
    async (status) => {
      respond(status, { statusCode: status, code: 'NOT_FOUND', message: 'x' });
      await expect(getPublishedPost(ID)).resolves.toBeNull();
    },
  );

  it('throws on a server error, so the failure is never cached', async () => {
    respond(500, { statusCode: 500, code: 'INTERNAL', message: 'boom' });
    await expect(getPublishedPost(ID)).rejects.toThrow('HTTP 500');
  });

  it('throws when the API cannot be reached', async () => {
    failNetwork();
    await expect(getPublishedPost(ID)).rejects.toThrow('fetch failed');
  });
});

describe('listPosts (BLG-02, GEN-05, GEN-16)', () => {
  it('returns the page and sends the page number', async () => {
    const fetch = respond(200, {
      page: 2,
      limit: 10,
      total: 11,
      totalPages: 2,
    });
    await expect(listPosts(2)).resolves.toEqual({
      items: [],
      page: 2,
      limit: 10,
      total: 11,
      totalPages: 2,
    });
    expect(requestedUrl(fetch)).toContain('page=2');
  });

  it('throws the API error, for the error boundary to offer Retry', async () => {
    respond(500, {
      statusCode: 500,
      code: 'INTERNAL',
      message: 'Internal server error',
    });
    const failure = listPosts(1);
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({ status: 500 });
  });

  it('throws when the API cannot be reached', async () => {
    failNetwork();
    await expect(listPosts(1)).rejects.toThrow('fetch failed');
  });
});
