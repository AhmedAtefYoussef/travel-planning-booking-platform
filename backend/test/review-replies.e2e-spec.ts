import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { Review } from '../src/modules/hotels';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

/**
 * HTL-26 (bonus), HTL-24, GEN-01, GEN-10, ACC-11: the moderator of a hotel replies to a review of that
 * hotel (one reply per review), edits or deletes it, the author is notified in-app and the public
 * review list carries the reply. Reviews are written straight into the collection: how a review comes
 * to exist is HTL-23's e2e suite.
 */
describe('Review replies (e2e): HTL-26', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  let reviews: Model<Review>;
  let hotelId: string;
  let otherHotelId: string;
  let moderator: LoggedIn;
  let otherModerator: LoggedIn;
  let author: LoggedIn;
  let stranger: LoggedIn;

  const createHotel = async (name: string) =>
    (
      await http()
        .post('/api/hotels')
        .set('x-dev-user', 'ADMIN')
        .send({ name, address: '5 Nile street', cityId: 'cairo' })
        .expect(201)
    ).body.id as string;

  const newReview = async (over: object = {}) =>
    (
      await reviews.create({
        hotelId: new Types.ObjectId(hotelId),
        reservationId: new Types.ObjectId(),
        userId: new Types.ObjectId(author.userId),
        rating: 4,
        text: 'Lovely stay',
        ...over,
      })
    )._id.toHexString();

  const reply = (
    id: string,
    who: LoggedIn | null,
    body: object = { text: 'Thank you!' },
  ) => {
    const req = http().post(`/api/reviews/${id}/reply`);
    if (who) req.set('Cookie', who.cookie);
    return req.send(body);
  };
  const publicList = async () =>
    (await http().get(`/api/hotels/${hotelId}/reviews`).expect(200)).body as {
      items: { id: string; reply: unknown }[];
    };
  const inbox = async (who: LoggedIn) =>
    (
      await http()
        .get('/api/notifications')
        .set('Cookie', who.cookie)
        .expect(200)
    ).body.items as { type: string; link: string; title: string }[];

  beforeAll(async () => {
    app = await createTestApp();
    reviews = app.get(getModelToken(Review.name));
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    hotelId = await createHotel('Reply Hotel');
    otherHotelId = await createHotel('Other Reply Hotel');
    moderator = await loginAs(app, Role.HotelModerator, {
      providerId: hotelId,
    });
    otherModerator = await loginAs(app, Role.HotelModerator, {
      providerId: otherHotelId,
    });
    author = await loginAs(app, Role.User);
    stranger = await loginAs(app, Role.User);
  });

  afterAll(async () => {
    await app.close();
  });

  it('HTL-26 lets the hotel moderator reply once, shows it in the public list and notifies the author', async () => {
    const id = await newReview();
    expect((await publicList()).items[0].reply).toBeNull();

    const res = await reply(id, moderator, { text: '  Thank you!  ' }).expect(
      201,
    );
    expect(res.body).toMatchObject({
      id,
      reply: { text: 'Thank you!', moderatorId: moderator.userId },
    });
    expect(typeof res.body.reply.repliedAt).toBe('string');

    // HTL-24: the public list (no sign-in) carries the reply next to its review.
    const listed = (await publicList()).items.find(
      (r: { id: string }) => r.id === id,
    );
    expect(listed?.reply).toMatchObject({
      text: 'Thank you!',
      moderatorId: moderator.userId,
    });

    // GEN-01: the review's author is notified, nobody else.
    const mine = await inbox(author);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      type: 'REVIEW_REPLIED',
      link: `/hotels/${hotelId}`,
    });
    expect(await inbox(stranger)).toHaveLength(0);

    // One reply per review: a second POST is 409 and does not notify again.
    const again = await reply(id, moderator, { text: 'Again' }).expect(409);
    expect(again.body.code).toBe('REVIEW_ALREADY_REPLIED');
    expect(await inbox(author)).toHaveLength(1);
  });

  it('HTL-26 is for the moderator of that hotel only: 401, 403 and 404', async () => {
    const id = await newReview();
    await reply(id, null).expect(401);
    await reply(id, author).expect(403);
    await reply(id, otherModerator).expect(403);
    await http()
      .post(`/api/reviews/${id}/reply`)
      .set('x-dev-user', 'ADMIN')
      .send({ text: 'Admin' })
      .expect(403);
    await reply(new Types.ObjectId().toHexString(), moderator).expect(404);
    await http()
      .post('/api/reviews/not-an-id/reply')
      .set('Cookie', moderator.cookie)
      .send({ text: 'x' })
      .expect(400);

    // A hidden review (GEN-10) answers like an unknown one.
    await reviews.updateOne({ _id: id }, { $set: { isHidden: true } });
    await reply(id, moderator).expect(404);
    expect((await reviews.findById(id).lean())!.reply).toBeUndefined();
  });

  it('HTL-26 validates the text: 1-1000 characters, nothing else', async () => {
    const id = await newReview();
    for (const body of [
      {},
      { text: '' },
      { text: '   ' },
      { text: 5 },
      { text: 'x'.repeat(1001) },
      { text: 'ok', extra: true },
    ]) {
      const res = await reply(id, moderator, body).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
    await reply(id, moderator, { text: 'y'.repeat(1000) }).expect(201);
  });

  it('HTL-26 edits and deletes the reply (moderator of the hotel only); the review can then be answered again', async () => {
    const id = await newReview();
    const patch = (who: LoggedIn, body: object = { text: 'Edited' }) =>
      http()
        .patch(`/api/reviews/${id}/reply`)
        .set('Cookie', who.cookie)
        .send(body);
    const remove = (who: LoggedIn) =>
      http().delete(`/api/reviews/${id}/reply`).set('Cookie', who.cookie);

    // No reply yet: 404 for the owner, 403 for another hotel's moderator.
    await patch(moderator).expect(404);
    await remove(moderator).expect(404);
    const first = await reply(id, moderator).expect(201);
    const notified = (await inbox(author)).length;

    await patch(otherModerator).expect(403);
    await patch(author).expect(403);
    await remove(otherModerator).expect(403);
    await patch(moderator, { text: '' }).expect(400);

    const edited = await patch(moderator).expect(200);
    expect(edited.body.reply).toMatchObject({ text: 'Edited' });
    // The original reply time is kept; the review's own updatedAt is not touched by a reply.
    expect(edited.body.reply.repliedAt).toBe(first.body.reply.repliedAt);
    expect(edited.body.updatedAt).toBe(first.body.updatedAt);
    // Editing does not notify the author again.
    expect(await inbox(author)).toHaveLength(notified);

    await remove(moderator).expect(204);
    expect(
      (await publicList()).items.find((r: { id: string }) => r.id === id)
        ?.reply,
    ).toBeNull();
    await remove(moderator).expect(404);
    await reply(id, moderator, { text: 'Second try' }).expect(201);
  });

  it('HTL-26 two simultaneous replies leave exactly one', async () => {
    const id = await newReview();
    const results = await Promise.all([
      reply(id, moderator, { text: 'One' }),
      reply(id, moderator, { text: 'Two' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});
