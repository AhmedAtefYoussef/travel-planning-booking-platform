import { Types } from 'mongoose';
import { ProviderType } from '../../common/auth/auth.types';
import type { ProviderListQueryDto } from './dto/provider-directory.dto';
import { ProviderDirectoryService } from './provider-directory.service';

const AIRLINE = new Types.ObjectId();
const HOTEL = new Types.ObjectId();

const airlineRow = {
  _id: AIRLINE,
  type: ProviderType.Airline,
  name: 'Directory Air',
  code: 'ZP',
  cityId: null,
  isActive: true,
};
const hotelRow = {
  _id: HOTEL,
  type: ProviderType.Hotel,
  name: 'Directory Hotel',
  code: null,
  cityId: 'cairo',
  isActive: false,
};

type Stage = Record<string, Record<string, unknown>>;

/** The sub-pipeline of the $unionWith stage (the hotel side). */
const unionOf = (stages: Stage[]): unknown[] =>
  stages[2].$unionWith.pipeline as unknown[];

function service(
  items: object[] = [airlineRow, hotelRow],
  total = items.length,
) {
  const pipelines: { model: string; pipeline: Stage[] }[] = [];
  const model = (name: string) => ({
    aggregate: jest.fn((pipeline: Stage[]) => {
      pipelines.push({ model: name, pipeline });
      return {
        exec: () =>
          Promise.resolve([{ items, total: total ? [{ n: total }] : [] }]),
      };
    }),
  });
  const svc = new ProviderDirectoryService(
    model('airlines') as never,
    model('hotels') as never,
  );
  return { svc, pipelines };
}

const q = (query: Partial<ProviderListQueryDto> = {}): ProviderListQueryDto =>
  ({ page: 1, ...query }) as ProviderListQueryDto;

describe('ProviderDirectoryService (ACC-15, ACC-13)', () => {
  it('reads airlines and hotels in one aggregation, sorted by name then id, 10 per page', async () => {
    const { svc, pipelines } = service();
    const page = await svc.list(q({ page: 3 }));
    expect(pipelines).toHaveLength(1);
    expect(pipelines[0].model).toBe('airlines');
    const stages = pipelines[0].pipeline;
    expect(stages[0]).toEqual({ $match: {} });
    expect(stages[2]).toMatchObject({ $unionWith: { coll: 'hotels' } });
    expect(stages[3]).toEqual({ $sort: { nameKey: 1, name: 1, _id: 1 } });
    expect(stages[4]).toEqual({
      $facet: {
        items: [{ $skip: 20 }, { $limit: 10 }, { $project: { nameKey: 0 } }],
        total: [{ $count: 'n' }],
      },
    });
    expect(page).toMatchObject({ page: 3, limit: 10, total: 2, totalPages: 1 });
  });

  it('shows id, type, name, code, cityId and isActive; code is null for a hotel and cityId for an airline', async () => {
    const { svc } = service();
    const page = await svc.list(q());
    expect(page.items).toEqual([
      {
        id: AIRLINE.toHexString(),
        type: 'AIRLINE',
        name: 'Directory Air',
        code: 'ZP',
        cityId: null,
        isActive: true,
      },
      {
        id: HOTEL.toHexString(),
        type: 'HOTEL',
        name: 'Directory Hotel',
        code: null,
        cityId: 'cairo',
        isActive: false,
      },
    ]);
  });

  it('type airline stays on airlines and type hotel runs on hotels, without a union', async () => {
    const airlines = service([airlineRow]);
    await airlines.svc.list(q({ type: 'airline' }));
    expect(airlines.pipelines[0].model).toBe('airlines');
    expect(JSON.stringify(airlines.pipelines[0].pipeline)).not.toContain(
      '$unionWith',
    );
    expect(JSON.stringify(airlines.pipelines[0].pipeline)).toContain(
      '"AIRLINE"',
    );

    const hotels = service([hotelRow]);
    await hotels.svc.list(q({ type: 'hotel' }));
    expect(hotels.pipelines[0].model).toBe('hotels');
    expect(JSON.stringify(hotels.pipelines[0].pipeline)).not.toContain(
      '$unionWith',
    );
    expect(JSON.stringify(hotels.pipelines[0].pipeline)).not.toContain(
      '"AIRLINE"',
    );
  });

  it('filters by status on both sides of the union', async () => {
    const { svc, pipelines } = service([]);
    await svc.list(q({ status: 'INACTIVE' }));
    const stages = pipelines[0].pipeline;
    expect(stages[0]).toEqual({ $match: { isActive: false } });
    expect(unionOf(stages)).toEqual([
      { $match: { isActive: false } },
      expect.anything(),
    ]);

    const active = service([]);
    await active.svc.list(q({ status: 'ACTIVE', type: 'hotel' }));
    expect(active.pipelines[0].pipeline[0]).toEqual({
      $match: { isActive: true },
    });
  });

  it('q is a case-insensitive substring of the name, and of the code for airlines only', async () => {
    const { svc, pipelines } = service([]);
    await svc.list(q({ q: '  zp  ' }));
    const contains = { $regex: 'zp', $options: 'i' };
    const stages = pipelines[0].pipeline;
    expect(stages[0]).toEqual({
      $match: { $or: [{ name: contains }, { code: contains }] },
    });
    expect(unionOf(stages)[0]).toEqual({
      $match: { $or: [{ name: contains }] },
    });
  });

  it('escapes regex characters in q so it is taken literally', async () => {
    const { svc, pipelines } = service([]);
    await svc.list(q({ q: 'a.b*(c)[d]\\' }));
    const first = pipelines[0].pipeline[0] as {
      $match: { $or: { name: { $regex: string } }[] };
    };
    const pattern = first.$match.$or[0].name.$regex;
    expect(pattern).toBe('a\\.b\\*\\(c\\)\\[d\\]\\\\');
    expect(new RegExp(pattern, 'i').test('xA.B*(C)[D]\\y')).toBe(true);
    expect(new RegExp(pattern, 'i').test('axbbc')).toBe(false);
  });

  it('a blank q adds no filter, and filters combine', async () => {
    const blank = service([]);
    await blank.svc.list(q({ q: '   ' }));
    expect(blank.pipelines[0].pipeline[0]).toEqual({ $match: {} });

    const both = service([]);
    await both.svc.list(q({ type: 'hotel', status: 'ACTIVE', q: 'nile' }));
    expect(both.pipelines[0].pipeline[0]).toEqual({
      $match: {
        isActive: true,
        $or: [{ name: { $regex: 'nile', $options: 'i' } }],
      },
    });
  });

  it('an empty result is an empty page with total 0', async () => {
    const { svc } = service([], 0);
    await expect(svc.list(q())).resolves.toEqual({
      items: [],
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
    });
  });
});
