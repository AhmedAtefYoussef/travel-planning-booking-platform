import { describe, expect, it } from 'vitest';
import {
  itineraryHotelsHref,
  itineraryHotelsPath,
  nightsBetween,
  parseHotelsQuery,
  toHotelsApiQuery,
} from './itinerary-search';

const queryOf = (href: string) => new URL(href, 'http://x').searchParams;
const hotels = (params: Record<string, string | string[]>, groups = 3) =>
  parseHotelsQuery(params, groups);

describe('parseHotelsQuery (ITN-25)', () => {
  it('uses the defaults for empty params', () => {
    expect(hotels({})).toEqual({
      query: { group: 1, guests: 2, rooms: 1, page: 1 },
      errors: {},
      raw: { group: '', guests: '', rooms: '' },
    });
  });

  it('treats empty strings as defaults without errors', () => {
    const { query, errors } = hotels({ group: '', guests: ' ', rooms: '' });
    expect(query).toEqual({ group: 1, guests: 2, rooms: 1, page: 1 });
    expect(errors).toEqual({});
  });

  it('reads valid values and trims them', () => {
    const { query, errors, raw } = hotels({
      group: ' 2 ',
      guests: '4',
      rooms: '2',
      page: '3',
    });
    expect(query).toEqual({ group: 2, guests: 4, rooms: 2, page: 3 });
    expect(errors).toEqual({});
    expect(raw.group).toBe('2');
  });

  it('uses the first value of an array', () => {
    expect(hotels({ guests: ['5', '6'] }).query.guests).toBe(5);
  });

  it.each<[string, string]>([
    ['zero', '0'],
    ['above the group count', '4'],
    ['not a number', 'x'],
    ['decimal', '1.5'],
    ['negative', '-1'],
  ])('rejects a group that is %s', (_label, group) => {
    const { query, errors, raw } = hotels({ group });
    expect(errors.group).toBe("Choose one of the itinerary's city groups.");
    expect(query.group).toBe(1);
    expect(raw.group).toBe(group);
  });

  it('accepts the last group', () => {
    expect(hotels({ group: '3' }).errors.group).toBeUndefined();
  });

  it.each<[string, string]>([
    ['zero', '0'],
    ['over the limit', '51'],
    ['text', 'many'],
  ])('rejects guests that are %s', (_label, guests) => {
    const { query, errors } = hotels({ guests });
    expect(errors.guests).toBe('Guests must be a whole number from 1 to 50.');
    expect(query.guests).toBe(2);
  });

  it('accepts exactly 50 guests', () => {
    expect(hotels({ guests: '50' }).errors.guests).toBeUndefined();
  });

  it.each<[string, string]>([
    ['zero', '0'],
    ['over the limit', '21'],
    ['text', 'x'],
  ])('rejects rooms that are %s', (_label, rooms) => {
    const { query, errors } = hotels({ rooms });
    expect(errors.rooms).toBe('Rooms must be a whole number from 1 to 20.');
    expect(query.rooms).toBe(1);
  });

  it('rejects more rooms than guests', () => {
    const { errors } = hotels({ guests: '2', rooms: '3' });
    expect(errors.rooms).toBe('Each room needs at least one guest.');
  });

  it('allows as many rooms as guests', () => {
    expect(hotels({ guests: '3', rooms: '3' }).errors).toEqual({});
  });

  it.each<[string, string]>([
    ['zero', '0'],
    ['too large', '100001'],
    ['text', 'abc'],
  ])(
    'falls back to page 1 without an error for a page that is %s',
    (_l, page) => {
      const { query, errors } = hotels({ page });
      expect(query.page).toBe(1);
      expect(errors).toEqual({});
    },
  );
});

describe('API queries (ITN-25)', () => {
  it('toHotelsApiQuery keeps the four fields', () => {
    expect(
      toHotelsApiQuery({ group: 2, guests: 3, rooms: 1, page: 4 }),
    ).toEqual({ group: 2, guests: 3, rooms: 1, page: 4 });
  });
});

describe('page URLs (ITN-25)', () => {
  it('hotels href always has the group and omits default rooms and page', () => {
    const href = itineraryHotelsHref('abc', { group: 1, guests: 2 });
    expect(href).toBe('/itineraries/mine/abc/hotels?group=1&guests=2');
  });

  it('hotels href includes rooms and page when not default', () => {
    const params = queryOf(
      itineraryHotelsHref('abc', { group: 2, guests: 4, rooms: 2, page: 3 }),
    );
    expect(params.get('rooms')).toBe('2');
    expect(params.get('page')).toBe('3');
  });

  it('encodes the itinerary id', () => {
    expect(itineraryHotelsHref('a/b')).toContain(
      '/itineraries/mine/a%2Fb/hotels',
    );
  });

  it('hotels path is the form action: the page without a query', () => {
    expect(itineraryHotelsPath('a/b')).toBe('/itineraries/mine/a%2Fb/hotels');
    expect(
      itineraryHotelsHref('abc').startsWith(itineraryHotelsPath('abc') + '?'),
    ).toBe(true);
  });
});

describe('nightsBetween (ITN-25)', () => {
  it.each<[string, string, string, number]>([
    ['within a month', '2028-03-01', '2028-03-04', 3],
    ['across a month end', '2028-01-30', '2028-02-02', 3],
    ['across a leap day', '2028-02-28', '2028-03-01', 2],
    ['across a DST change', '2028-03-26', '2028-03-28', 2],
    ['the same day', '2028-03-01', '2028-03-01', 0],
  ])('counts nights %s', (_label, checkIn, checkOut, expected) => {
    expect(nightsBetween(checkIn, checkOut)).toBe(expected);
  });
});
