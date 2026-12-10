import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { Itinerary } from '../src/modules/itineraries';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

interface PostBody {
  id: string;
  itinerary: {
    id: string;
    title: string;
    dayCount: number;
    countries: string[];
  } | null;
}

/** BLG-13: the author attaches one of their itineraries to a post; readers see it only while it is public. */
describe('Blog attach itinerary (e2e): BLG-13', () => {
  let app: INestApplication<App>;
  let itineraries: Model<Itinerary>;
  let author: LoggedIn;
  let other: LoggedIn;
  const http = () => request(app.getHttpServer());

  const makeItinerary = async (
    as: LoggedIn,
    visibility: 'PUBLIC' | 'PRIVATE',
    title = 'Egypt in a week',
  ): Promise<string> => {
    const res = await http()
      .post('/api/itineraries')
      .set('Cookie', as.cookie)
      .send({ title, countries: ['EG'], startDate: '2027-03-01', visibility })
      .expect(201);
    return (res.body as { id: string }).id;
  };
  const makePost = async (as: LoggedIn, status = 'PUBLISHED') =>
    (
      await http()
        .post('/api/posts')
        .set('Cookie', as.cookie)
        .send({ title: 'Cairo', body: 'Body', status })
        .expect(201)
    ).body as PostBody;
  const attach = (
    as: LoggedIn,
    postId: string,
    itineraryId: string | null | undefined,
  ) =>
    http()
      .patch(`/api/posts/${postId}/itinerary`)
      .set('Cookie', as.cookie)
      .send(itineraryId === undefined ? {} : { itineraryId });
  const publicPost = async (postId: string) =>
    (await http().get(`/api/posts/${postId}`).expect(200)).body as PostBody;

  beforeAll(async () => {
    app = await createTestApp();
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    itineraries = app.get<Model<Itinerary>>(getModelToken(Itinerary.name));
    author = await loginAs(app, Role.User);
    other = await loginAs(app, Role.User);
  });
  afterAll(async () => {
    await app.close();
  });

  it('BLG-13 attaches a public itinerary: the post page and the list show the compact card', async () => {
    const itineraryId = await makeItinerary(author, 'PUBLIC');
    await itineraries.updateOne(
      { _id: itineraryId },
      { $push: { days: { _id: new Types.ObjectId(), order: 1, cityId: 'x' } } },
    );
    const post = await makePost(author);
    const res = await attach(author, post.id, itineraryId).expect(200);
    const card = {
      id: itineraryId,
      title: 'Egypt in a week',
      dayCount: 1,
      countries: ['EG'],
    };
    expect(res.body).toMatchObject({ id: post.id, itinerary: card });
    expect((await publicPost(post.id)).itinerary).toEqual(card);
    const list = await http().get('/api/posts').expect(200);
    const found = (list.body as { items: PostBody[] }).items.find(
      (p) => p.id === post.id,
    );
    expect(found?.itinerary).toEqual(card);
  });

  it('BLG-13 a post with nothing attached has itinerary null', async () => {
    const post = await makePost(author);
    expect(post.itinerary).toBeNull();
    expect((await publicPost(post.id)).itinerary).toBeNull();
  });

  it('BLG-13 null detaches', async () => {
    const itineraryId = await makeItinerary(author, 'PUBLIC');
    const post = await makePost(author);
    await attach(author, post.id, itineraryId).expect(200);
    const res = await attach(author, post.id, null).expect(200);
    expect((res.body as PostBody).itinerary).toBeNull();
    expect((await publicPost(post.id)).itinerary).toBeNull();
  });

  it('BLG-13 a private itinerary can be attached, but readers do not see it while the author does', async () => {
    const itineraryId = await makeItinerary(author, 'PRIVATE');
    const post = await makePost(author);
    const res = await attach(author, post.id, itineraryId).expect(200);
    expect((res.body as PostBody).itinerary).toMatchObject({ id: itineraryId });
    expect((await publicPost(post.id)).itinerary).toBeNull();
    const mine = await http()
      .get(`/api/posts/mine/${post.id}`)
      .set('Cookie', author.cookie)
      .expect(200);
    expect((mine.body as PostBody).itinerary?.id).toBe(itineraryId);
    // Making it public later shows it to readers at once.
    await http()
      .patch(`/api/itineraries/${itineraryId}`)
      .set('Cookie', author.cookie)
      .send({ visibility: 'PUBLIC' })
      .expect(200);
    expect((await publicPost(post.id)).itinerary?.id).toBe(itineraryId);
  });

  it('BLG-13 an itinerary an admin hid is not shown to readers', async () => {
    const itineraryId = await makeItinerary(author, 'PUBLIC');
    const post = await makePost(author);
    await attach(author, post.id, itineraryId).expect(200);
    await itineraries.updateOne({ _id: itineraryId }, { isHidden: true });
    expect((await publicPost(post.id)).itinerary).toBeNull();
  });

  it('BLG-13 deleting the itinerary does not break the post', async () => {
    const itineraryId = await makeItinerary(author, 'PUBLIC');
    const post = await makePost(author);
    await attach(author, post.id, itineraryId).expect(200);
    await http()
      .delete(`/api/itineraries/${itineraryId}`)
      .set('Cookie', author.cookie)
      .expect(204);
    expect((await publicPost(post.id)).itinerary).toBeNull();
    const mine = await http()
      .get(`/api/posts/mine/${post.id}`)
      .set('Cookie', author.cookie)
      .expect(200);
    expect((mine.body as PostBody).itinerary).toBeNull();
  });

  it('BLG-13 the author can attach only their own itinerary (someone else’s or unknown is 404)', async () => {
    const theirs = await makeItinerary(other, 'PUBLIC');
    const post = await makePost(author);
    await attach(author, post.id, theirs).expect(404);
    await attach(author, post.id, new Types.ObjectId().toHexString()).expect(
      404,
    );
    expect((await publicPost(post.id)).itinerary).toBeNull();
  });

  it('BLG-13 only the author changes it: 403 on a published post, 404 on a draft, 401 for a guest', async () => {
    const mine = await makeItinerary(other, 'PUBLIC');
    const live = await makePost(author);
    const draft = await makePost(author, 'DRAFT');
    await attach(other, live.id, mine).expect(403);
    await attach(other, draft.id, mine).expect(404);
    await http()
      .patch(`/api/posts/${live.id}/itinerary`)
      .send({ itineraryId: null })
      .expect(401);
  });

  it('BLG-13 a draft can carry an itinerary before it is published', async () => {
    const itineraryId = await makeItinerary(author, 'PUBLIC');
    const draft = await makePost(author, 'DRAFT');
    await attach(author, draft.id, itineraryId).expect(200);
    await http()
      .patch(`/api/posts/${draft.id}`)
      .set('Cookie', author.cookie)
      .send({ status: 'PUBLISHED' })
      .expect(200);
    expect((await publicPost(draft.id)).itinerary?.id).toBe(itineraryId);
  });

  it('BLG-13 a missing, malformed or unknown-field body is 400; a bad post id is 400', async () => {
    const post = await makePost(author);
    await attach(author, post.id, undefined).expect(400);
    await attach(author, post.id, 'not-an-id').expect(400);
    await http()
      .patch(`/api/posts/${post.id}/itinerary`)
      .set('Cookie', author.cookie)
      .send({ itineraryId: null, extra: 1 })
      .expect(400);
    await attach(author, 'not-an-id', null).expect(400);
    await attach(author, new Types.ObjectId().toHexString(), null).expect(404);
  });
});
