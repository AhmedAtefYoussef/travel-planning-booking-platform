import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  getAuthorPage,
  getPublishedPost,
  listPosts,
  listTagPosts,
} from './posts.server';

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

describe('listPosts with a keyword (BLG-09)', () => {
  it('sends the keyword and keeps the order the API chose', async () => {
    const fetch = respond(200, {
      page: 1,
      limit: 10,
      total: 2,
      totalPages: 1,
      items: [{ id: 'b' }, { id: 'a' }],
    });
    const result = await listPosts(1, 'cairo');
    expect(result.items.map((p) => p.id)).toEqual(['b', 'a']);
    expect(requestedUrl(fetch)).toContain('q=cairo');
  });

  it('sends no q without a keyword', async () => {
    const fetch = respond(200, { page: 1, limit: 10, total: 0, totalPages: 0 });
    await listPosts(1);
    expect(requestedUrl(fetch)).not.toContain('q=');
  });
});

describe('listTagPosts (BLG-08)', () => {
  it('asks for the tag and page', async () => {
    const fetch = respond(200, {
      page: 2,
      limit: 10,
      total: 11,
      totalPages: 2,
    });
    await expect(listTagPosts('egypt', 2)).resolves.toMatchObject({
      items: [],
      page: 2,
    });
    expect(requestedUrl(fetch)).toContain('/api/tags/egypt/posts?page=2');
  });

  it('throws the API error for the error boundary', async () => {
    respond(500, { statusCode: 500, code: 'INTERNAL', message: 'boom' });
    await expect(listTagPosts('egypt', 1)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('getAuthorPage (BLG-12)', () => {
  it('returns the page and asks for both page numbers', async () => {
    const fetch = respond(200, { id: ID, name: 'Malak' });
    await expect(getAuthorPage(ID, 2, 3)).resolves.toMatchObject({ id: ID });
    const url = requestedUrl(fetch);
    expect(url).toContain(`/api/authors/${ID}`);
    expect(url).toContain('page=2');
    expect(url).toContain('itinerariesPage=3');
  });

  it.each([404, 400])('treats HTTP %i as "not found"', async (status) => {
    respond(status, { statusCode: status, code: 'NOT_FOUND', message: 'x' });
    await expect(getAuthorPage(ID, 1, 1)).resolves.toBeNull();
  });

  it('throws on a server error, so the failure is never cached', async () => {
    respond(500, { statusCode: 500, code: 'INTERNAL', message: 'boom' });
    await expect(getAuthorPage(ID, 1, 1)).rejects.toThrow('HTTP 500');
  });
});
