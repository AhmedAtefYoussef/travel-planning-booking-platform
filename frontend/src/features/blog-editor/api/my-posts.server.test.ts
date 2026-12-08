import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { GET } = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock('@/shared/api/server', () => ({ serverApi: async () => ({ GET }) }));

import { loadMyPost, loadMyPosts, UNREACHABLE } from './my-posts.server';

const ID = '64b7f0c2a1b2c3d4e5f60718';
const res = (status: number) => new Response(null, { status });

beforeEach(() => {
  GET.mockReset();
});

describe('BLG-03 loadMyPosts', () => {
  it("returns the page of the author's posts", async () => {
    GET.mockResolvedValue({
      data: {
        items: [{ id: ID }],
        page: 2,
        limit: 10,
        total: 11,
        totalPages: 2,
      },
      response: res(200),
    });
    expect(await loadMyPosts(2)).toEqual({
      ok: true,
      data: {
        items: [{ id: ID }],
        page: 2,
        limit: 10,
        total: 11,
        totalPages: 2,
      },
    });
    expect(GET).toHaveBeenCalledWith('/api/posts/mine', {
      params: { query: { page: 2 } },
    });
  });

  it("gives the API's message when it refuses", async () => {
    GET.mockResolvedValue({
      error: { message: 'Try later' },
      response: res(503),
    });
    expect(await loadMyPosts(1)).toEqual({ ok: false, reason: 'Try later' });
  });

  it('gives a generic message when the API is unreachable', async () => {
    GET.mockImplementation(() => Promise.reject(new TypeError('fetch failed')));
    expect(await loadMyPosts(1)).toEqual({ ok: false, reason: UNREACHABLE });
  });
});

describe('BLG-04 loadMyPost', () => {
  it('returns the post', async () => {
    GET.mockResolvedValue({ data: { id: ID }, response: res(200) });
    expect(await loadMyPost(ID)).toEqual({ ok: true, data: { id: ID } });
  });

  it("treats another user's post and an unknown id as not found", async () => {
    for (const status of [403, 404, 400]) {
      GET.mockResolvedValue({ error: { message: 'x' }, response: res(status) });
      const result = await loadMyPost(`${ID.slice(0, -1)}${status % 10}`);
      expect(result).toMatchObject({ ok: false, notFound: true });
    }
  });

  it('reports a server failure as an error, not as not found', async () => {
    GET.mockResolvedValue({ error: { message: 'Boom' }, response: res(500) });
    expect(await loadMyPost('64b7f0c2a1b2c3d4e5f60799')).toEqual({
      ok: false,
      notFound: false,
      reason: 'Boom',
    });
  });
});
