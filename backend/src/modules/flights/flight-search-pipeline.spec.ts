import { buildSearchPipeline, priceRangeStage } from './flight-search-pipeline';

const day = {
  start: new Date('2030-06-01T00:00:00Z'),
  end: new Date('2030-06-02T00:00:00Z'),
};
const base = {
  from: 'CAI',
  to: 'LHR',
  day,
  now: new Date('2030-01-01T00:00:00Z'),
  seats: 2,
  page: 3,
};

describe('priceRangeStage (FLT-15)', () => {
  it('adds no stage without bounds and an inclusive range otherwise', () => {
    expect(priceRangeStage(undefined, undefined)).toEqual([]);
    expect(priceRangeStage(100, 500)).toEqual([
      { $match: { 'cabins.priceMinor': { $gte: 100, $lte: 500 } } },
    ]);
    expect(priceRangeStage(undefined, 500)).toEqual([
      { $match: { 'cabins.priceMinor': { $lte: 500 } } },
    ]);
  });
});

describe('buildSearchPipeline (FLT-11, FLT-12, FLT-15, GEN-05)', () => {
  it('filters seats and cabin class, sorts by departure by default, 10 per page', () => {
    const stages = buildSearchPipeline({ ...base, cabinClass: 'ECONOMY' });
    expect(stages).toContainEqual({
      $match: {
        'cabins.seatsAvailable': { $gte: 2 },
        'cabins.class': 'ECONOMY',
      },
    });
    expect(stages).toContainEqual({
      $sort: expect.objectContaining({ departureUtc: 1 }),
    });
    expect(stages[stages.length - 1]).toEqual({
      $facet: {
        items: [{ $skip: 20 }, { $limit: 10 }],
        total: [{ $count: 'n' }],
      },
    });
  });

  it('sorts by price when asked', () => {
    const sort = buildSearchPipeline({ ...base, sort: 'price' }).find(
      (s) => '$sort' in s,
    ) as { $sort: Record<string, number> };
    expect(Object.keys(sort.$sort)[0]).toBe('cabin.priceMinor');
  });
});
