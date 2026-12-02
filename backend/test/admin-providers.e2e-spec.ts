import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Role } from '../src/common/auth/auth.types';
import {
  loadReferenceDataset,
  ReferenceSeedService,
} from '../src/modules/reference';
import { loginAs, type LoggedIn } from './support/auth';
import { createTestApp } from './support/create-test-app';

const DATA_DIR = join(__dirname, '..', 'seed', 'data');

interface Row {
  id: string;
  type: 'AIRLINE' | 'HOTEL';
  name: string;
  code: string | null;
  cityId: string | null;
  isActive: boolean;
}

/**
 * ACC-15, ACC-13, ACC-11, GEN-05: the admin's read-only list of airlines and hotels. Other suites share
 * the database, so every assertion narrows with q to this suite's own name prefix ("ZpDir"); own airline
 * codes ZP and ZR (used by no other suite).
 */
describe('Admin provider list (e2e): ACC-15', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  let admin: LoggedIn;
  const ids: Record<'alpha' | 'zulu' | 'beta' | 'mike', string> = {
    alpha: '',
    zulu: '',
    beta: '',
    mike: '',
  };

  const list = (query: string, who: LoggedIn | null = admin) => {
    const req = http().get(`/api/admin/providers${query}`);
    return who ? req.set('Cookie', who.cookie) : req;
  };
  const rows = async (query: string): Promise<Row[]> =>
    (await list(query).expect(200)).body.items as Row[];

  beforeAll(async () => {
    app = await createTestApp();
    await app.get(ReferenceSeedService).seed(loadReferenceDataset(DATA_DIR));
    admin = await loginAs(app, Role.Admin);
    const airline = async (name: string, code: string) =>
      (
        await http()
          .post('/api/airlines')
          .set('Cookie', admin.cookie)
          .send({ name, code })
          .expect(201)
      ).body.id as string;
    const hotel = async (name: string) =>
      (
        await http()
          .post('/api/hotels')
          .set('Cookie', admin.cookie)
          .send({ name, address: '1 Nile street', cityId: 'cairo' })
          .expect(201)
      ).body.id as string;
    ids.alpha = await airline('ZpDir Alpha Air', 'ZP');
    ids.zulu = await airline('ZpDir Zulu Air', 'ZR');
    ids.beta = await hotel('ZpDir Beta Hotel');
    ids.mike = await hotel('ZpDir Mike Hotel');
    await http()
      .patch(`/api/admin/providers/hotel/${ids.beta}/deactivate`)
      .set('Cookie', admin.cookie)
      .send({})
      .expect(200);
    await http()
      .patch(`/api/admin/providers/airline/${ids.zulu}/deactivate`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'ACC-15 list suite' })
      .expect(200);
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists airlines and hotels together, sorted by name, with the page envelope and no caching', async () => {
    const res = await list('?q=zpdir').expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body).toMatchObject({
      page: 1,
      limit: 10,
      total: 4,
      totalPages: 1,
    });
    expect(res.body.items).toEqual([
      {
        id: ids.alpha,
        type: 'AIRLINE',
        name: 'ZpDir Alpha Air',
        code: 'ZP',
        cityId: null,
        isActive: true,
      },
      {
        id: ids.beta,
        type: 'HOTEL',
        name: 'ZpDir Beta Hotel',
        code: null,
        cityId: 'cairo',
        isActive: false,
      },
      {
        id: ids.mike,
        type: 'HOTEL',
        name: 'ZpDir Mike Hotel',
        code: null,
        cityId: 'cairo',
        isActive: true,
      },
      {
        id: ids.zulu,
        type: 'AIRLINE',
        name: 'ZpDir Zulu Air',
        code: 'ZR',
        cityId: null,
        isActive: false,
      },
    ]);
  });

  it('filters by type, spelled like the PATCH path and case-insensitively', async () => {
    const airlines = await rows('?q=zpdir&type=airline');
    expect(airlines.map((r) => r.id)).toEqual([ids.alpha, ids.zulu]);
    const hotels = await rows('?q=zpdir&type=HOTEL');
    expect(hotels.map((r) => r.id)).toEqual([ids.beta, ids.mike]);
    expect(hotels.every((r) => r.type === 'HOTEL')).toBe(true);
  });

  it('filters by status, across both kinds', async () => {
    const active = await rows('?q=zpdir&status=ACTIVE');
    expect(active.map((r) => r.id)).toEqual([ids.alpha, ids.mike]);
    const inactive = await rows('?q=zpdir&status=inactive');
    expect(inactive.map((r) => r.id)).toEqual([ids.beta, ids.zulu]);
    const inactiveHotels = await rows('?q=zpdir&status=INACTIVE&type=hotel');
    expect(inactiveHotels.map((r) => r.id)).toEqual([ids.beta]);
  });

  it('q is a case-insensitive substring of the name; an airline is also found by its code', async () => {
    expect((await rows('?q=ZPDIR%20mike')).map((r) => r.id)).toEqual([
      ids.mike,
    ]);
    expect(
      (await rows('?q=%20%20zpdir%20alpha%20%20')).map((r) => r.id),
    ).toEqual([ids.alpha]);
    const byCode = await rows('?type=airline&q=zr');
    expect(byCode.map((r) => r.id)).toContain(ids.zulu);
    expect(byCode.every((r) => r.type === 'AIRLINE')).toBe(true);
    // Taken literally: regex characters match nothing instead of everything.
    expect(await rows('?q=zpdir.*')).toEqual([]);
    expect(await rows('?q=%28')).toEqual([]);
  });

  it('pages exactly across both kinds: page 2 continues the same order', async () => {
    const all = await rows('?q=zpdir');
    const one = await rows('?q=zpdir&page=2');
    expect(one).toEqual([]);
    const names = all.map((r) => r.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const beyond = await list('?q=zpdir&page=999').expect(200);
    expect(beyond.body).toMatchObject({
      page: 999,
      limit: 10,
      items: [],
      total: 4,
      totalPages: 1,
    });
  });

  it('shows a provider deactivated through PATCH as inactive and active again after reactivation', async () => {
    await http()
      .patch(`/api/admin/providers/hotel/${ids.beta}/reactivate`)
      .set('Cookie', admin.cookie)
      .send({})
      .expect(200);
    const after = await rows('?q=zpdir%20beta');
    expect(after).toHaveLength(1);
    expect(after[0].isActive).toBe(true);
    await http()
      .patch(`/api/admin/providers/hotel/${ids.beta}/deactivate`)
      .set('Cookie', admin.cookie)
      .send({})
      .expect(200);
    expect((await rows('?q=zpdir%20beta'))[0].isActive).toBe(false);
  });

  it.each([
    ['type=plane', 'type'],
    ['type=airline,hotel', 'type'],
    ['status=SUSPENDED', 'status'],
    ['status=', 'status'],
    [`q=${'a'.repeat(101)}`, 'q'],
    ['q=a&q=b', 'q'],
    ['page=0', 'page'],
    ['limit=5', 'limit'],
  ])('rejects ?%s with 400 and a field error on %s', async (query, field) => {
    const res = await list(`?${query}`).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(
      (res.body.fieldErrors as { field: string }[]).map((e) => e.field),
    ).toContain(field);
  });

  it('is for admins only: guests 401, users and moderators 403 (ACC-11)', async () => {
    await list('?q=zpdir', null).expect(401);
    await list('?q=zpdir', await loginAs(app, Role.User)).expect(403);
    await list(
      '?q=zpdir',
      await loginAs(app, Role.AirlineModerator, { providerId: ids.alpha }),
    ).expect(403);
    await list(
      '?q=zpdir',
      await loginAs(app, Role.HotelModerator, { providerId: ids.mike }),
    ).expect(403);
  });
});
