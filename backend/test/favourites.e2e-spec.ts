import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

/**
 * BON-02: a registered user saves hotels and public itineraries to a favourites list and views it.
 * Only an active hotel or an itinerary anyone may open can be saved; the list reads the items live and
 * marks the ones that have gone as no longer available. Each user sees only their own list (ACC-11).
 */
describe('Favourites (e2e): BON-02', () => {
  let app: INestApplication<App>;
  let connection: Connection;
  const http = () => request(app.getHttpServer());

  const hotel = async (fields: Record<string, unknown> = {}) =>
    (
      await connection.collection('hotels').insertOne({
        name: 'Nile View Hotel',
        address: '1 Corniche',
        cityId: '1',
        countryCode: 'EG',
        description: '',
        photos: ['/uploads/hotels/a.jpg', '/uploads/hotels/b.jpg'],
        starClass: 4,
        amenities: [],
        cancellationTiers: [],
        isActive: true,
        ratingAvg: 4.5,
        ratingCount: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...fields,
      })
    ).insertedId.toHexString();

  const itinerary = async (
    owner: LoggedIn,
    fields: Record<string, unknown> = {},
  ) =>
    (
      await connection.collection('itineraries').insertOne({
        ownerId: new Types.ObjectId(owner.userId),
        title: 'Ten days in Egypt',
        countries: ['EG'],
        startDate: '2027-03-01',
        visibility: 'PUBLIC',
        days: [
          { _id: new Types.ObjectId(), order: 1, cityId: '1', notes: '' },
          { _id: new Types.ObjectId(), order: 2, cityId: '1', notes: '' },
        ],
        isHidden: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...fields,
      })
    ).insertedId.toHexString();

  const save = (who: LoggedIn, type: string, id: string) =>
    http().put(`/api/favourites/${type}/${id}`).set('Cookie', who.cookie);

  const list = (who: LoggedIn, query = '') =>
    http().get(`/api/favourites${query}`).set('Cookie', who.cookie);

  beforeAll(async () => {
    app = await createTestApp();
    connection = app.get<Connection>(getConnectionToken());
  });

  afterAll(async () => {
    await app.close();
  });

  it('BON-02 saves a hotel and a public itinerary and lists them newest first with their details', async () => {
    const me = await loginAs(app, Role.User);
    const author = await loginAs(app, Role.User);
    const hotelId = await hotel();
    const itineraryId = await itinerary(author);

    const savedHotel = await save(me, 'hotel', hotelId).expect(200);
    expect(savedHotel.body).toMatchObject({
      type: 'HOTEL',
      targetId: hotelId,
      available: true,
      hotel: {
        name: 'Nile View Hotel',
        cityId: '1',
        countryCode: 'EG',
        starClass: 4,
        averageRating: 4.5,
        photo: '/uploads/hotels/a.jpg',
      },
    });
    await save(me, 'itinerary', itineraryId).expect(200);

    const res = await list(me).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.total).toBe(2);
    expect(res.body.items.map((i: { type: string }) => i.type)).toEqual([
      'ITINERARY',
      'HOTEL',
    ]);
    expect(res.body.items[0]).toMatchObject({
      targetId: itineraryId,
      available: true,
      itinerary: {
        title: 'Ten days in Egypt',
        startDate: '2027-03-01',
        days: 2,
        countries: ['EG'],
      },
    });
    expect(res.body.items[0].hotel).toBeUndefined();

    const hotelsOnly = await list(me, '?type=hotel').expect(200);
    expect(hotelsOnly.body.items).toHaveLength(1);
    expect(hotelsOnly.body.items[0].targetId).toBe(hotelId);
  });

  it('BON-02 saving twice keeps one entry and removing is idempotent', async () => {
    const me = await loginAs(app, Role.User);
    const hotelId = await hotel();

    const first = await save(me, 'hotel', hotelId).expect(200);
    const again = await save(me, 'hotel', hotelId).expect(200);
    expect(again.body.id).toBe(first.body.id);
    expect(again.body.savedAt).toBe(first.body.savedAt);
    expect((await list(me).expect(200)).body.total).toBe(1);

    await http()
      .delete(`/api/favourites/hotel/${hotelId}`)
      .set('Cookie', me.cookie)
      .expect(204);
    await http()
      .delete(`/api/favourites/hotel/${hotelId}`)
      .set('Cookie', me.cookie)
      .expect(204);
    expect((await list(me).expect(200)).body.total).toBe(0);
  });

  it('BON-02 refuses with 404 what is not an active hotel or a public itinerary (ACC-11, ACC-15, GEN-10)', async () => {
    const me = await loginAs(app, Role.User);
    const author = await loginAs(app, Role.User);
    const unknown = new Types.ObjectId().toHexString();
    const inactiveHotel = await hotel({ isActive: false });
    const privateItinerary = await itinerary(author, { visibility: 'PRIVATE' });
    const hiddenItinerary = await itinerary(author, { isHidden: true });

    for (const [type, id] of [
      ['hotel', unknown],
      ['hotel', inactiveHotel],
      ['itinerary', unknown],
      ['itinerary', privateItinerary],
      ['itinerary', hiddenItinerary],
    ]) {
      const res = await save(me, type, id).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    }
    // A hotel id is not an itinerary.
    await save(me, 'itinerary', await hotel()).expect(404);
    expect((await list(me).expect(200)).body.total).toBe(0);
  });

  it('BON-02 hides an itinerary whose author is deactivated (ACC-12)', async () => {
    const me = await loginAs(app, Role.User);
    const author = await loginAs(app, Role.User);
    const itineraryId = await itinerary(author);
    await save(me, 'itinerary', itineraryId).expect(200);

    await connection
      .collection('users')
      .updateOne(
        { _id: new Types.ObjectId(author.userId) },
        { $set: { status: 'DEACTIVATED' } },
      );

    await save(me, 'itinerary', itineraryId).expect(404);
    const res = await list(me).expect(200);
    expect(res.body.items[0]).toMatchObject({
      targetId: itineraryId,
      available: false,
    });
  });

  it('BON-02 keeps items that went away in the list as not available, without details', async () => {
    const me = await loginAs(app, Role.User);
    const author = await loginAs(app, Role.User);
    const hotelId = await hotel();
    const itineraryId = await itinerary(author);
    await save(me, 'hotel', hotelId).expect(200);
    await save(me, 'itinerary', itineraryId).expect(200);

    await connection
      .collection('hotels')
      .updateOne(
        { _id: new Types.ObjectId(hotelId) },
        { $set: { isActive: false } },
      );
    await connection
      .collection('itineraries')
      .updateOne(
        { _id: new Types.ObjectId(itineraryId) },
        { $set: { visibility: 'PRIVATE' } },
      );

    const res = await list(me).expect(200);
    expect(res.body.total).toBe(2);
    for (const item of res.body.items) {
      expect(item.available).toBe(false);
      expect(item.hotel).toBeUndefined();
      expect(item.itinerary).toBeUndefined();
    }
  });

  it('BON-02 pages 10 at a time (GEN-05) and shows each user only their own (ACC-11)', async () => {
    const me = await loginAs(app, Role.User);
    const other = await loginAs(app, Role.User);
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(await hotel({ name: `Hotel ${i}` }));
    for (const id of ids) await save(me, 'hotel', id).expect(200);

    const first = await list(me).expect(200);
    expect(first.body).toMatchObject({ total: 12, page: 1, totalPages: 2 });
    expect(first.body.items).toHaveLength(10);
    const second = await list(me, '?page=2').expect(200);
    expect(second.body.items).toHaveLength(2);

    expect((await list(other).expect(200)).body.total).toBe(0);
  });

  it('BON-02 tells which of a page of ids are saved', async () => {
    const me = await loginAs(app, Role.User);
    const a = await hotel();
    const b = await hotel();
    const c = await hotel();
    await save(me, 'hotel', a).expect(200);
    await save(me, 'hotel', c).expect(200);

    const res = await http()
      .get(`/api/favourites/saved?type=HOTEL&ids=${b},${c},${a},${c}`)
      .set('Cookie', me.cookie)
      .expect(200);
    expect(res.body.ids).toEqual([c, a]);

    const itineraries = await http()
      .get(`/api/favourites/saved?type=ITINERARY&ids=${a}`)
      .set('Cookie', me.cookie)
      .expect(200);
    expect(itineraries.body.ids).toEqual([]);
  });

  it('BON-02 validates the type, the ids and the page (GEN-02)', async () => {
    const me = await loginAs(app, Role.User);
    const id = await hotel();

    const badType = await save(me, 'flight', id).expect(400);
    expect(badType.body.fieldErrors[0].field).toBe('type');
    await save(me, 'hotel', 'not-an-id').expect(400);
    await list(me, '?type=FLIGHT').expect(400);
    await list(me, '?page=0').expect(400);

    const saved = (query: string) =>
      http().get(`/api/favourites/saved?${query}`).set('Cookie', me.cookie);
    await saved(`ids=${id}`).expect(400);
    await saved('type=HOTEL').expect(400);
    await saved('type=HOTEL&ids=nope').expect(400);
    const tooMany = Array.from({ length: 51 }, () =>
      new Types.ObjectId().toHexString(),
    ).join(',');
    await saved(`type=HOTEL&ids=${tooMany}`).expect(400);
  });

  it('BON-02 is for signed-in travellers only', async () => {
    const id = await hotel();
    await http().get('/api/favourites').expect(401);
    await http().put(`/api/favourites/hotel/${id}`).expect(401);

    const admin = await loginAs(app, Role.Admin);
    await list(admin).expect(403);
    await save(admin, 'hotel', id).expect(403);
  });
});
