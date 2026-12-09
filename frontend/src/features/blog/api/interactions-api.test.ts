import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  addComment,
  deleteComment,
  getLikeStatus,
  likePost,
  listComments,
  reportContent,
  unlikePost,
  updateComment,
} from './interactions-api';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('@/shared/api/refresh', () => ({ refreshSession: refresh }));

const client = vi.hoisted(() => ({
  GET: vi.fn(),
  POST: vi.fn(),
  PATCH: vi.fn(),
  DELETE: vi.fn(),
}));
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  api: client,
}));

const ok = (data: unknown, status = 200) =>
  Promise.resolve({
    data,
    error: undefined,
    response: new Response(null, { status }),
  });

beforeEach(() => vi.clearAllMocks());

describe('blog interaction requests', () => {
  it('reads a page of comments and treats missing items as none (BLG-05)', async () => {
    client.GET.mockReturnValue(
      ok({ page: 2, limit: 10, total: 10, totalPages: 1 }),
    );
    await expect(listComments('p1', 2)).resolves.toMatchObject({
      items: [],
      page: 2,
    });
    expect(client.GET).toHaveBeenCalledWith('/api/posts/{id}/comments', {
      params: { path: { id: 'p1' }, query: { page: 2 } },
    });
  });

  it('posts, edits and deletes comments (BLG-05, BLG-07)', async () => {
    client.POST.mockReturnValue(ok({ id: 'c1' }, 201));
    client.PATCH.mockReturnValue(ok({ id: 'c1' }));
    client.DELETE.mockReturnValue(ok(undefined, 204));
    await addComment('p1', 'Hello');
    await updateComment('c1', 'Hi');
    await deleteComment('c1');
    expect(client.POST).toHaveBeenCalledWith('/api/posts/{id}/comments', {
      params: { path: { id: 'p1' } },
      body: { body: 'Hello' },
    });
    expect(client.PATCH).toHaveBeenCalledWith('/api/comments/{id}', {
      params: { path: { id: 'c1' } },
      body: { body: 'Hi' },
    });
    expect(client.DELETE).toHaveBeenCalledWith('/api/comments/{id}', {
      params: { path: { id: 'c1' } },
    });
  });

  it('reads the live count and likedByMe after refreshing the session (BLG-06)', async () => {
    const order: string[] = [];
    refresh.mockImplementation(async () => {
      order.push('refresh');
      return true;
    });
    client.GET.mockImplementation(() => {
      order.push('get');
      return ok({ id: 'p1', likeCount: 9, likedByMe: true });
    });
    await expect(getLikeStatus('p1')).resolves.toEqual({
      liked: true,
      likeCount: 9,
    });
    expect(order).toEqual(['refresh', 'get']);
    expect(client.GET).toHaveBeenCalledWith('/api/posts/{id}', {
      params: { path: { id: 'p1' } },
    });
  });

  it('can skip the refresh when the session was just used (BLG-06)', async () => {
    client.GET.mockReturnValue(
      ok({ id: 'p1', likeCount: 2, likedByMe: false }),
    );
    await getLikeStatus('p1', { refresh: false });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('likes and unlikes, returning the new count (BLG-06)', async () => {
    client.POST.mockReturnValue(
      ok({ postId: 'p1', liked: true, likeCount: 4 }),
    );
    client.DELETE.mockReturnValue(
      ok({ postId: 'p1', liked: false, likeCount: 3 }),
    );
    await expect(likePost('p1')).resolves.toMatchObject({ likeCount: 4 });
    await expect(unlikePost('p1')).resolves.toMatchObject({ liked: false });
    expect(client.POST).toHaveBeenCalledWith('/api/posts/{id}/like', {
      params: { path: { id: 'p1' } },
    });
  });

  it('reports an item and turns API errors into ApiError (GEN-09)', async () => {
    client.POST.mockReturnValueOnce(ok({ id: 'r1' }, 201));
    await reportContent('COMMENT', 'c1', 'Spam');
    expect(client.POST).toHaveBeenCalledWith('/api/reports', {
      body: { targetType: 'COMMENT', targetId: 'c1', reason: 'Spam' },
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
    await expect(reportContent('POST', 'p1', 'Spam')).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});
