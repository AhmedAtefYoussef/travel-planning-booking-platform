import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
  api: { POST: vi.fn(), DELETE: vi.fn() },
}));
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  api,
}));

import { ApiError } from '@/shared/api/errors';
import { createPost, deletePost } from './editor-api';

const ok = (data: unknown, status = 200) => ({
  data,
  response: new Response(null, { status }),
});
const ID = '64b7f0c2a1b2c3d4e5f60718';

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
});

describe('BLG-01 createPost', () => {
  it('sends the post as JSON', async () => {
    api.POST.mockResolvedValue(ok({ id: ID }, 201));
    const post = await createPost({
      title: 'A week in Cairo',
      body: 'Day one.',
      tags: ['egypt'],
      status: 'DRAFT',
    });
    expect(post).toEqual({ id: ID });
    expect(api.POST).toHaveBeenCalledWith('/api/posts', {
      body: {
        title: 'A week in Cairo',
        body: 'Day one.',
        tags: ['egypt'],
        status: 'DRAFT',
      },
    });
  });

  it("throws the API's error with its field errors", async () => {
    api.POST.mockResolvedValue({
      error: {
        statusCode: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: [
          { field: 'title', message: 'title must be 1-150 characters' },
        ],
      },
      response: new Response(null, { status: 400 }),
    });
    const error = await createPost({
      title: '',
      body: 'x',
      tags: [],
      status: 'DRAFT',
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fieldErrors).toEqual({
      title: 'title must be 1-150 characters',
    });
  });
});

describe('BLG-04 deletePost', () => {
  it('deletes the post', async () => {
    api.DELETE.mockResolvedValue(ok(undefined, 204));
    await deletePost(ID);
    expect(api.DELETE).toHaveBeenCalledWith('/api/posts/{id}', {
      params: { path: { id: ID } },
    });
  });
});
