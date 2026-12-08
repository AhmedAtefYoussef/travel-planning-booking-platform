import { beforeEach, describe, expect, it, vi } from 'vitest';

const { api } = vi.hoisted(() => ({
  api: { POST: vi.fn(), PATCH: vi.fn(), DELETE: vi.fn() },
}));
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  api,
}));

import { ApiError } from '@/shared/api/errors';
import {
  createPost,
  deletePost,
  removeImage,
  updatePost,
  uploadImages,
} from './editor-api';

const ok = (data: unknown, status = 200) => ({
  data,
  response: new Response(null, { status }),
});
const ID = '64b7f0c2a1b2c3d4e5f60718';
const photo = new File(['x'], 'nile.png', { type: 'image/png' });

/** The body as the browser would send it, after the call's own serializer. */
function sentBody(call: unknown[]): unknown {
  const init = call[1] as {
    body: unknown;
    bodySerializer?: (b: unknown) => unknown;
  };
  return init.bodySerializer ? init.bodySerializer(init.body) : init.body;
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
});

describe('BLG-01 createPost', () => {
  it('sends JSON when there are no photos', async () => {
    api.POST.mockResolvedValue(ok({ id: ID }, 201));
    const post = await createPost({
      title: 'A week in Cairo',
      body: 'Day one.',
      tags: ['egypt'],
      status: 'DRAFT',
      images: [],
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

  it('sends one multipart request with the fields, each tag and each photo (GEN-08)', async () => {
    api.POST.mockResolvedValue(ok({ id: ID }, 201));
    await createPost({
      title: 'Nile',
      body: 'Boats.',
      tags: ['egypt', 'nile'],
      status: 'PUBLISHED',
      images: [photo, photo],
    });
    const form = sentBody(api.POST.mock.calls[0]) as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect(form.get('title')).toBe('Nile');
    expect(form.get('body')).toBe('Boats.');
    expect(form.get('status')).toBe('PUBLISHED');
    expect(form.getAll('tags')).toEqual(['egypt', 'nile']);
    expect(form.getAll('images')).toHaveLength(2);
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
      images: [],
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fieldErrors).toEqual({
      title: 'title must be 1-150 characters',
    });
  });
});

describe('BLG-04 / BLG-10 changes to an existing post', () => {
  it('patches only the given fields', async () => {
    api.PATCH.mockResolvedValue(ok({ id: ID }));
    await updatePost(ID, { tags: ['nile'], status: 'PUBLISHED' });
    expect(api.PATCH).toHaveBeenCalledWith('/api/posts/{id}', {
      params: { path: { id: ID } },
      body: { tags: ['nile'], status: 'PUBLISHED' },
    });
  });

  it('deletes the post', async () => {
    api.DELETE.mockResolvedValue(ok(undefined, 204));
    await deletePost(ID);
    expect(api.DELETE).toHaveBeenCalledWith('/api/posts/{id}', {
      params: { path: { id: ID } },
    });
  });

  it('uploads photos as multipart "images"', async () => {
    api.POST.mockResolvedValue(ok({ id: ID }, 201));
    await uploadImages(ID, [photo]);
    expect(api.POST.mock.calls[0][0]).toBe('/api/posts/{id}/images');
    const form = sentBody(api.POST.mock.calls[0]) as FormData;
    expect(form.getAll('images')).toHaveLength(1);
  });

  it('removes a photo by its image id', async () => {
    api.DELETE.mockResolvedValue(ok({ id: ID }));
    await removeImage(ID, 'abc');
    expect(api.DELETE).toHaveBeenCalledWith(
      '/api/posts/{id}/images/{imageId}',
      { params: { path: { id: ID, imageId: 'abc' } } },
    );
  });
});
