// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

const order: string[] = [];
vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  connection: vi.fn(async () => {
    order.push('connection');
  }),
}));
vi.mock('next/headers', () => ({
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
});
