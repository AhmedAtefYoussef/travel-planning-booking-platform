import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
  api: { DELETE: vi.fn() },
}));
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  api,
}));

import { deletePost } from './editor-api';

const ok = (data: unknown, status = 200) => ({
  data,
  response: new Response(null, { status }),
});
const ID = '64b7f0c2a1b2c3d4e5f60718';

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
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
