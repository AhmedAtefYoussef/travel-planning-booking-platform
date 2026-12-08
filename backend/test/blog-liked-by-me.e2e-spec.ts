import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { Like } from '../src/modules/blog/schemas/like.schema';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

interface PostRow {
  id: string;
  likedByMe: boolean;
}
interface PageBody {
  items: PostRow[];
}
type Where = 'detail' | 'search' | 'browse' | 'tag' | 'author';
const WHERE: Where[] = ['detail', 'search', 'browse', 'tag', 'author'];

/** BLG-06: post responses tell the viewer whether they like the post, so the UI can render the toggle. */
describe('Blog likedByMe (e2e): BLG-06', () => {
  let app: INestApplication<App>;
  let author: LoggedIn;
  let liker: LoggedIn;
  let other: LoggedIn;
  let likedId: string;
  let plainId: string;
  const http = () => request(app.getHttpServer());
  const get = async (path: string, who?: LoggedIn): Promise<unknown> => {
    const req = http().get(path);
    if (who) void req.set('Cookie', who.cookie);
    return (await req.expect(200)).body as unknown;
  };
  const flag = (page: unknown, id: string): boolean | undefined =>
    (page as PageBody).items.find((p) => p.id === id)?.likedByMe;

  /** The flag of one post as seen on each public page, for a viewer (undefined = guest). */
  const seen = async (where: Where, id: string, who?: LoggedIn) => {
    switch (where) {
      case 'detail':
        return ((await get(`/api/posts/${id}`, who)) as PostRow).likedByMe;
      case 'search':
        return flag(await get('/api/posts?q=likedbyme', who), id);
      case 'browse':
        return flag(await get('/api/posts', who), id);
      case 'tag':
        return flag(await get('/api/tags/likedbyme/posts', who), id);
      case 'author':
        return flag(
          (
            (await get(`/api/authors/${author.userId}`, who)) as {
              posts: unknown;
            }
          ).posts,
          id,
        );
    }
  };

  beforeAll(async () => {
    app = await createTestApp();
    author = await loginAs(app, Role.User);
    liker = await loginAs(app, Role.User);
    other = await loginAs(app, Role.User);
    const publish = async (title: string): Promise<string> =>
      (
        await http()
          .post('/api/posts')
          .set('Cookie', author.cookie)
          .send({
            title,
            body: `Body of ${title}`,
            tags: ['likedbyme'],
            status: 'PUBLISHED',
          })
          .expect(201)
      ).body.id as string;
    likedId = await publish('Liked by the liker');
    plainId = await publish('Not liked by anyone');
    await http()
      .post(`/api/posts/${likedId}/like`)
      .set('Cookie', liker.cookie)
      .expect(200);
  });
  afterAll(async () => {
    await app.close();
  });

  it('BLG-06 a guest sees likedByMe false on every public page (no 401)', async () => {
    for (const where of WHERE) expect(await seen(where, likedId)).toBe(false);
  });

  it('BLG-06 the liker sees true on detail, search, browse, tag page and author page, false on other posts', async () => {
    for (const where of WHERE) {
      expect(await seen(where, likedId, liker)).toBe(true);
      expect(await seen(where, plainId, liker)).toBe(false);
    }
  });

  it('BLG-06 another user sees false', async () => {
    for (const where of WHERE) {
      expect(await seen(where, likedId, other)).toBe(false);
    }
  });

  it('BLG-06 an invalid session cookie on a public page is a guest, not a 401', async () => {
    const res = await http()
      .get(`/api/posts/${likedId}`)
      .set('Cookie', 'access_token=not-a-jwt')
      .expect(200);
    expect((res.body as PostRow).likedByMe).toBe(false);
  });

  it('BLG-06 the author sees the flag on /mine and /mine/:id', async () => {
    await http()
      .post(`/api/posts/${plainId}/like`)
      .set('Cookie', author.cookie)
      .expect(200);
    const list = await get('/api/posts/mine', author);
    expect(flag(list, plainId)).toBe(true);
    expect(flag(list, likedId)).toBe(false);
    expect(
      ((await get(`/api/posts/mine/${plainId}`, author)) as PostRow).likedByMe,
    ).toBe(true);
    await http()
      .delete(`/api/posts/${plainId}/like`)
      .set('Cookie', author.cookie)
      .expect(200);
    expect(
      ((await get(`/api/posts/mine/${plainId}`, author)) as PostRow).likedByMe,
    ).toBe(false);
  });

  it('BLG-06 like and unlike responses carry the updated value and the pages follow', async () => {
    const liked = await http()
      .post(`/api/posts/${plainId}/like`)
      .set('Cookie', other.cookie)
      .expect(200);
    expect(liked.body).toMatchObject({ liked: true, likedByMe: true });
    expect(await seen('detail', plainId, other)).toBe(true);
    expect(await seen('browse', plainId, other)).toBe(true);
    const unliked = await http()
      .delete(`/api/posts/${plainId}/like`)
      .set('Cookie', other.cookie)
      .expect(200);
    expect(unliked.body).toMatchObject({ liked: false, likedByMe: false });
    expect(await seen('detail', plainId, other)).toBe(false);
    expect(await seen('browse', plainId, other)).toBe(false);
  });

  it('BLG-06 optional routes are never cached across users (Vary and Cache-Control)', async () => {
    const res = await http().get('/api/posts').expect(200);
    expect(res.headers.vary).toMatch(/Cookie/i);
    expect(res.headers['cache-control']).toBe('private, no-cache');
  });

  it('BLG-06 a logged-out session, a suspended user and drafts or hidden posts give no signed-in view', async () => {
    const leaver = await loginAs(app, Role.User);
    await http()
      .post(`/api/posts/${plainId}/like`)
      .set('Cookie', leaver.cookie)
      .expect(200);
    await http()
      .post('/api/auth/logout')
      .set('Cookie', leaver.cookie)
      .expect(204);
    expect(await seen('detail', plainId, leaver)).toBe(false);

    const banned = await loginAs(app, Role.User);
    await http()
      .post(`/api/posts/${likedId}/like`)
      .set('Cookie', banned.cookie)
      .expect(200);
    const admin = await loginAs(app, Role.Admin);
    await http()
      .patch(`/api/admin/accounts/${banned.userId}/suspend`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Abusive comments on the blog' })
      .expect(200);
    expect(await seen('detail', likedId, banned)).toBe(false);

    const draft = (
      await http()
        .post('/api/posts')
        .set('Cookie', author.cookie)
        .send({ title: 'Secret draft', body: 'b' })
        .expect(201)
    ).body as PostRow;
    await http()
      .get(`/api/posts/${draft.id}`)
      .set('Cookie', author.cookie)
      .expect(404);
    await http()
      .patch(`/api/admin/content/post/${plainId}/hide`)
      .set('Cookie', admin.cookie)
      .expect(200);
    await http()
      .get(`/api/posts/${plainId}`)
      .set('Cookie', author.cookie)
      .expect(404);
  });

  it('BLG-06 a page issues ONE batched like query for the viewer and none for a guest', async () => {
    const likes = app.get<Model<Like>>(getModelToken(Like.name));
    const find = jest.spyOn(likes, 'find');
    const findOne = jest.spyOn(likes, 'findOne');
    const exists = jest.spyOn(likes, 'exists');
    const count = jest.spyOn(likes, 'countDocuments');
    try {
      await get('/api/posts', liker);
      expect(find).toHaveBeenCalledTimes(1);
      find.mockClear();
      await get('/api/posts');
      expect(find).not.toHaveBeenCalled();
      expect(findOne).not.toHaveBeenCalled();
      expect(exists).not.toHaveBeenCalled();
      expect(count).not.toHaveBeenCalled();
    } finally {
      jest.restoreAllMocks();
    }
  });
});
