import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import { Hotel } from '../src/modules/hotels';
import { Itinerary, ItineraryVisibility } from '../src/modules/itineraries';
import { AccountStatus, User } from '../src/modules/users';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

interface ListBody {
  items: {
    type: string;
    targetId: string;
    hotel: { id: string; name: string } | null;
    itinerary: { id: string; title: string; author: { name: string } } | null;
  }[];
  page: number;
  total: number;
  totalPages: number;
}

/** BON-02: a registered user saves hotels and public itineraries to a favourites list and views it. */
describe('Favourites (e2e): BON-02', () => {
  let app: INestApplication<App>;
  let hotels: Model<Hotel>;
  let itineraries: Model<Itinerary>;
  let users: Model<User>;
  let me: LoggedIn;
  let other: LoggedIn;
  const http = () => request(app.getHttpServer());

  const makeHotel = (name: string, over: Record<string, unknown> = {}) =>
    hotels.create({
      name,
      address: '1 Nile Street',
      cityId: 'cairo',
      countryCode: 'EG',
      starClass: 4,
      photos: ['/uploads/hotels/a.jpg'],
      ...over,
    });
  const makeItinerary = (
    owner: LoggedIn,
    title: string,
    over: Record<string, unknown> = {},
  ) =>
    itineraries.create({
      ownerId: new Types.ObjectId(owner.userId),
      title,
      countries: ['EG'],
      startDate: '2027-06-01',
      visibility: ItineraryVisibility.Public,
      days: [{ order: 1, cityId: 'cairo', notes: '' }],
      ...over,
    });
  const put = (who: LoggedIn, type: string, id: string) =>
    http().put(`/api/favourites/${type}/${id}`).set('Cookie', who.cookie);
  const del = (who: LoggedIn, type: string, id: string) =>
    http().delete(`/api/favourites/${type}/${id}`).set('Cookie', who.cookie);
  const list = (who: LoggedIn, query = '') =>
    http().get(`/api/favourites${query}`).set('Cookie', who.cookie);

  beforeAll(async () => {
    app = await createTestApp();
    hotels = app.get(getModelToken(Hotel.name));
    itineraries = app.get(getModelToken(Itinerary.name));
    users = app.get(getModelToken(User.name));
    me = await loginAs(app, Role.User);
    other = await loginAs(app, Role.User);
  });
  afterAll(async () => {
    await app.close();
  });

  it('BON-02 adds a hotel idempotently and lists it with a summary', async () => {
    const hotel = await makeHotel('Nile Fav Hotel');
    const id = hotel.id;
    const first = await put(me, 'HOTEL', id).expect(200);
    expect(first.body).toEqual({
      type: 'HOTEL',
      targetId: id,
      favourited: true,
    });
    await put(me, 'HOTEL', id).expect(200);
    const listed = await list(me, '?type=HOTEL').expect(200);
    const body = listed.body as ListBody;
    expect(body.total).toBe(1);
    expect(body.items[0].type).toBe('HOTEL');
    expect(body.items[0].hotel).toMatchObject({ id, name: 'Nile Fav Hotel' });
    expect(body.items[0].itinerary).toBeNull();
    const ids = await http()
      .get('/api/favourites/ids?type=HOTEL')
      .set('Cookie', me.cookie)
      .expect(200);
    expect(ids.body).toEqual({ ids: [id] });
  });

  it('BON-02 removes a favourite idempotently and keeps other users separate', async () => {
    const hotel = await makeHotel('Shared Hotel');
    const id = hotel.id;
    await put(me, 'HOTEL', id).expect(200);
    await put(other, 'HOTEL', id).expect(200);
    const gone = await del(me, 'HOTEL', id).expect(200);
    expect(gone.body).toEqual({
      type: 'HOTEL',
      targetId: id,
      favourited: false,
    });
    await del(me, 'HOTEL', id).expect(200);
    const mine = (await list(me, '?type=HOTEL').expect(200)).body as ListBody;
    expect(mine.items.map((i) => i.targetId)).not.toContain(id);
    const theirs = (await list(other, '?type=HOTEL').expect(200))
      .body as ListBody;
    expect(theirs.items.map((i) => i.targetId)).toContain(id);
  });

  it('BON-02 favourites a public itinerary, newest first, with the author', async () => {
    const author = await loginAs(app, Role.User);
    const a = await makeItinerary(author, 'Pyramids week');
    const b = await makeItinerary(author, 'Luxor trip');
    await put(me, 'ITINERARY', a.id).expect(200);
    await put(me, 'ITINERARY', b.id).expect(200);
    const body = (await list(me, '?type=ITINERARY').expect(200))
      .body as ListBody;
    expect(body.items.map((i) => i.targetId)).toEqual([b.id, a.id]);
    expect(body.items[0].itinerary).toMatchObject({
      title: 'Luxor trip',
      author: { name: 'E2E USER' },
    });
    expect(body.items[0].hotel).toBeNull();
  });

  it('BON-02 is 404 for a missing, inactive, private, hidden or deactivated-owner target', async () => {
    const missing = new Types.ObjectId().toHexString();
    await put(me, 'HOTEL', missing).expect(404);
    await put(me, 'ITINERARY', missing).expect(404);
    const inactive = await makeHotel('Closed Hotel', { isActive: false });
    await put(me, 'HOTEL', inactive.id).expect(404);
    const owner = await loginAs(app, Role.User);
    const priv = await makeItinerary(owner, 'Secret', {
      visibility: ItineraryVisibility.Private,
    });
    await put(me, 'ITINERARY', priv.id).expect(404);
    const hidden = await makeItinerary(owner, 'Hidden', { isHidden: true });
    await put(me, 'ITINERARY', hidden.id).expect(404);
    const gone = await loginAs(app, Role.User);
    const goneIt = await makeItinerary(gone, 'From a gone user');
    await users.updateOne(
      { _id: gone.userId },
      { status: AccountStatus.Deactivated },
    );
    await put(me, 'ITINERARY', goneIt.id).expect(404);
  });

  it('BON-02 silently omits favourites that became private, hidden, deactivated or deleted', async () => {
    const owner = await loginAs(app, Role.User);
    const hotel = await makeHotel('Soon Closed');
    const it = await makeItinerary(owner, 'Soon Private');
    const gone = await makeItinerary(owner, 'Soon Deleted');
    const hidden = await makeItinerary(owner, 'Soon Hidden');
    const who = await loginAs(app, Role.User);
    await put(who, 'HOTEL', hotel.id).expect(200);
    for (const t of [it, gone, hidden]) {
      await put(who, 'ITINERARY', t.id).expect(200);
    }
    await hotels.updateOne({ _id: hotel._id }, { isActive: false });
    await itineraries.updateOne(
      { _id: it._id },
      { visibility: ItineraryVisibility.Private },
    );
    await itineraries.deleteOne({ _id: gone._id });
    await itineraries.updateOne({ _id: hidden._id }, { isHidden: true });
    const all = (await list(who).expect(200)).body as ListBody;
    expect(all.items).toEqual([]);
    expect(all.total).toBe(0);
  });

  it('BON-02 lists both types together, 10 per page, newest first', async () => {
    const who = await loginAs(app, Role.User);
    const made: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const h = await makeHotel(`Paged ${i}`);
      made.push(h.id);
      await put(who, 'HOTEL', h.id).expect(200);
    }
    const p1 = (await list(who).expect(200)).body as ListBody;
    expect(p1).toMatchObject({ page: 1, total: 12, totalPages: 2 });
    expect(p1.items).toHaveLength(10);
    expect(p1.items[0].targetId).toBe(made[11]);
    const p2 = (await list(who, '?page=2').expect(200)).body as ListBody;
    expect(p2.items).toHaveLength(2);
    await list(who, '?limit=5').expect(400);
  });

  it('BON-02 rejects a bad type or id (400) and requires a registered user', async () => {
    const id = new Types.ObjectId().toHexString();
    await put(me, 'CAR', id).expect(400);
    await put(me, 'HOTEL', 'nope').expect(400);
    await list(me, '?type=CAR').expect(400);
    await http().put(`/api/favourites/HOTEL/${id}`).expect(401);
    await http().get('/api/favourites').expect(401);
    await http().get('/api/favourites/ids').expect(401);
    const admin = await loginAs(app, Role.Admin);
    await put(admin, 'HOTEL', id).expect(403);
  });
});
