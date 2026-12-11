// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_PROXY_BODY_BYTES } from '@/shared/config/upload-limits';
import { config, proxy } from './proxy';

const COOKIE = 'access_token=abc';
const ID = 'a1b2c3d4e5f60718293a4b5c';

function req(path: string, cookie?: string) {
  return new NextRequest(`http://localhost:3001${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

function stubApi(statusFor: (path: string) => number) {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >(async (url) => {
    const path = new URL(url).pathname;
    if (path === '/api/auth/me')
      return Response.json({ role: 'USER', mustChangePassword: false });
    const status = statusFor(path);
    return status === 200
      ? Response.json({ id: ID })
      : new Response(null, { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const isNext = (res: Response) => res.headers.get('x-middleware-next') === '1';
const isNotFound = (res: Response) =>
  res.status === 404 &&
  (res.headers.get('x-middleware-rewrite') ?? '').includes(
    '/_forbidden-section',
  );

afterEach(() => vi.unstubAllGlobals());

describe('FLT-17 and HTL-02 detail pages answer 404 before streaming', () => {
  it.each([
    ['/flights', `/api/flights/${ID}`],
    ['/hotels', `/api/hotels/${ID}`],
  ])('answers 404 for an unknown id under %s', async (base, apiPath) => {
    const fetchMock = stubApi(() => 404);
    expect(isNotFound(await proxy(req(`${base}/${ID}`)))).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe(`http://localhost:3000${apiPath}`);
  });

  it('lets an existing flight render', async () => {
    stubApi(() => 200);
    expect(isNext(await proxy(req(`/flights/${ID}?adults=1`)))).toBe(true);
  });

  it('answers 404 for a malformed id without asking the API', async () => {
    const fetchMock = stubApi(() => 200);
    expect(isNotFound(await proxy(req('/hotels/not-an-id')))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('leaves the page to show its own error when the API fails', async () => {
    stubApi(() => 503);
    expect(isNext(await proxy(req(`/flights/${ID}`)))).toBe(true);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('connection refused');
      }),
    );
    expect(isNext(await proxy(req(`/hotels/${ID}`)))).toBe(true);
  });

  it('gives up on a slow API and renders the page as usual', async () => {
    const fetchMock = vi.fn(
      async (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('timed out', 'TimeoutError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    expect(isNext(await proxy(req(`/flights/${ID}`)))).toBe(true);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  }, 10_000);

  it('does not check the list pages', async () => {
    const fetchMock = stubApi(() => 404);
    expect(isNext(await proxy(req('/flights?from=CAI')))).toBe(true);
    expect(isNext(await proxy(req('/hotels')))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ACC-11 booking detail pages answer 404 for another traveller', () => {
  it.each([
    ['/bookings/flights', `/api/flight-bookings/${ID}`],
    ['/bookings/hotels', `/api/hotel-bookings/${ID}`],
  ])('answers 404 when the API hides %s', async (base, apiPath) => {
    const fetchMock = stubApi((path) => (path === apiPath ? 404 : 200));
    const res = await proxy(req(`${base}/${ID}`, COOKIE));
    expect(isNotFound(res)).toBe(true);
    const call = fetchMock.mock.calls.find(([u]) => u.endsWith(apiPath));
    expect((call?.[1]?.headers as Record<string, string>).cookie).toBe(COOKIE);
  });

  it('lets the owner open their booking', async () => {
    stubApi(() => 200);
    const res = await proxy(req(`/bookings/flights/${ID}`, COOKIE));
    expect(isNext(res)).toBe(true);
  });

  it('still redirects a visitor without a session before asking about the booking', async () => {
    const fetchMock = stubApi(() => 200);
    const res = await proxy(req(`/bookings/flights/${ID}`));
    expect(res.status).toBe(307);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('GEN-08 oversized uploads', () => {
  const upload = (length: number | null) =>
    new NextRequest('http://localhost:3001/api/posts/abc/images', {
      method: 'POST',
      headers: {
        'content-type': 'multipart/form-data; boundary=x',
        ...(length === null ? {} : { 'content-length': String(length) }),
      },
    });

  it('answers 413 in the API error shape above the proxy limit', async () => {
    const res = await proxy(upload(MAX_PROXY_BODY_BYTES + 1));
    expect(res.status).toBe(413);
    expect(res.headers.get('content-type')).toContain('application/json');
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      path: '/api/posts/abc/images',
    });
    expect(typeof body.message).toBe('string');
    expect(body.fieldErrors).toEqual([]);
  });

  it('lets a body at the limit through, the API stays the authority', async () => {
    expect(isNext(await proxy(upload(MAX_PROXY_BODY_BYTES)))).toBe(true);
  });

  it('lets a body without a length through', async () => {
    expect(isNext(await proxy(upload(null)))).toBe(true);
  });

  it('only runs for multipart API requests', () => {
    const api = config.matcher.find((m) => typeof m !== 'string');
    expect(api).toMatchObject({
      source: '/api/:path*',
      has: [
        { type: 'header', key: 'content-type', value: 'multipart/form-data.*' },
      ],
    });
  });
});

describe('BLG-02, BLG-12 and ITN-21 public pages answer 404 before streaming', () => {
  it.each([
    ['/blog', `/api/posts/${ID}`],
    ['/authors', `/api/authors/${ID}`],
    ['/itineraries', `/api/itineraries/public/${ID}`],
  ])('answers 404 for an unknown id under %s', async (base, apiPath) => {
    const fetchMock = stubApi(() => 404);
    expect(isNotFound(await proxy(req(`${base}/${ID}`)))).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe(`http://localhost:3000${apiPath}`);
  });

  it.each(['/blog', '/authors', '/itineraries'])(
    'lets an existing resource under %s render',
    async (base) => {
      stubApi(() => 200);
      expect(isNext(await proxy(req(`${base}/${ID}`)))).toBe(true);
    },
  );

  it('answers 404 for a malformed id without asking the API', async () => {
    const fetchMock = stubApi(() => 200);
    expect(isNotFound(await proxy(req('/authors/not-an-id')))).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not mistake the listing, tag and own-content routes for ids', async () => {
    const fetchMock = stubApi(() => 404);
    for (const path of ['/blog', '/blog/tags/egypt', '/itineraries']) {
      expect(isNext(await proxy(req(path)))).toBe(true);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('runs on the three detail routes', () => {
    expect(config.matcher).toEqual(
      expect.arrayContaining(['/blog/:id', '/authors/:id', '/itineraries/:id']),
    );
  });
});
