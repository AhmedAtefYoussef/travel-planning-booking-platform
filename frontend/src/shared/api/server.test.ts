// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

const order: string[] = [];
vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  connection: vi.fn(async () => {
    order.push('connection');
  }),
}));
const incoming = new Map<string, string>();
vi.mock('next/headers', () => ({
  headers: vi.fn(async () => ({
    get: (name: string): string | null => incoming.get(name) ?? null,
  })),
  cookies: vi.fn(async () => {
    order.push('cookies');
    return { toString: (): string => 'access_token=abc' };
  }),
}));

import { serverApi } from './server';

describe('GEN-16 server API client', () => {
  it('moves to request time before reading cookies or fetching', async () => {
    const api = await serverApi();
    expect(order).toEqual(['connection', 'cookies']);
    expect(typeof api.GET).toBe('function');
  });

  it("passes the visitor's X-Forwarded-For on to the API (ADR-0007)", async () => {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      seen.push(request);
      return new Response('{}', { status: 200 });
    });
    incoming.set('x-forwarded-for', '203.0.113.7');
    const api = await serverApi();
    await api.GET('/api/auth/me');
    expect(seen[0]?.headers.get('x-forwarded-for')).toBe('203.0.113.7');
    expect(seen[0]?.headers.get('cookie')).toBe('access_token=abc');
    incoming.clear();
    await (await serverApi()).GET('/api/auth/me');
    expect(seen[1]?.headers.get('x-forwarded-for')).toBeNull();
    vi.unstubAllGlobals();
  });
});
