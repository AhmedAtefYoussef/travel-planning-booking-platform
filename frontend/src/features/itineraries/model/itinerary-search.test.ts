import { describe, expect, it } from 'vitest';
import {
  itineraryFlightsHref,
  itineraryHotelsHref,
  nightsBetween,
  parseFlightsQuery,
  parseHotelsQuery,
  toFlightsApiQuery,
  toHotelsApiQuery,
  type FlightsQuery,
} from './itinerary-search';

const queryOf = (href: string) => new URL(href, 'http://x').searchParams;
const hotels = (params: Record<string, string | string[]>, groups = 3) =>
  parseHotelsQuery(params, groups);
const flights = (params: Record<string, string | string[]>) =>
  parseFlightsQuery(params);

describe('parseHotelsQuery', () => {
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

describe('parseFlightsQuery', () => {
  it('uses the defaults for empty params', () => {
    expect(flights({})).toEqual({
      query: {
        tripType: 'ONE_WAY',
        adults: 1,
        children: 0,
        infants: 0,
        page: 1,
        returnPage: 1,
      },
      errors: {},
      raw: {
        origin: '',
        tripType: '',
        departureDate: '',
        returnDate: '',
        adults: '',
        children: '',
        infants: '',
        cabinClass: '',
      },
    });
  });

  it('upper-cases a valid origin', () => {
    expect(flights({ origin: ' cai ' }).query.origin).toBe('CAI');
  });

  it.each<[string]>([['ca'], ['cairo'], ['c4i']])(
    'rejects the origin %s',
    (origin) => {
      const { query, errors } = flights({ origin });
      expect(errors.origin).toBe('Choose the airport you fly from.');
      expect(query.origin).toBeUndefined();
    },
  );

  it.each<[string, string]>([
    ['round_trip', 'ROUND_TRIP'],
    ['One_Way', 'ONE_WAY'],
  ])('reads the trip type %s case-insensitively', (value, expected) => {
    expect(flights({ tripType: value }).query.tripType).toBe(expected);
  });

  it('rejects an unknown trip type and falls back to one way', () => {
    const { query, errors } = flights({ tripType: 'MULTI' });
    expect(errors.tripType).toBeDefined();
    expect(query.tripType).toBe('ONE_WAY');
  });

  it('keeps valid dates', () => {
    const { query, errors } = flights({
      tripType: 'ROUND_TRIP',
      departureDate: '2028-03-01',
      returnDate: '2028-03-09',
    });
    expect(query.departureDate).toBe('2028-03-01');
    expect(query.returnDate).toBe('2028-03-09');
    expect(errors).toEqual({});
  });

  it('accepts a same-day return', () => {
    const { errors } = flights({
      tripType: 'ROUND_TRIP',
      departureDate: '2028-03-01',
      returnDate: '2028-03-01',
    });
    expect(errors).toEqual({});
  });

  it.each<[string]>([['2028-02-30'], ['tomorrow'], ['2028-3-1']])(
    'rejects the departure date %s',
    (departureDate) => {
      const { query, errors } = flights({ departureDate });
      expect(errors.departureDate).toBe('Enter a valid date.');
      expect(query.departureDate).toBeUndefined();
    },
  );

  it('rejects an invalid return date', () => {
    const { query, errors } = flights({
      tripType: 'ROUND_TRIP',
      returnDate: '2028-13-01',
    });
    expect(errors.returnDate).toBe('Enter a valid date.');
    expect(query.returnDate).toBeUndefined();
  });

  it('drops a return date on a one-way trip without an error', () => {
    const { query, errors } = flights({
      departureDate: '2028-03-01',
      returnDate: '2028-03-09',
    });
    expect(query.returnDate).toBeUndefined();
    expect(errors).toEqual({});
  });

  it('rejects a return before the departure and drops it', () => {
    const { query, errors } = flights({
      tripType: 'ROUND_TRIP',
      departureDate: '2028-03-09',
      returnDate: '2028-03-01',
    });
    expect(errors.returnDate).toBe(
      'The return cannot be before the departure.',
    );
    expect(query.returnDate).toBeUndefined();
    expect(query.departureDate).toBe('2028-03-09');
  });

  it.each<[string, string]>([
    ['0', 'Adults must be a whole number from 1 to 9.'],
    ['10', 'Adults must be a whole number from 1 to 9.'],
    ['x', 'Adults must be a whole number from 1 to 9.'],
  ])('rejects adults of %s', (adults, message) => {
    const { query, errors } = flights({ adults });
    expect(errors.adults).toBe(message);
    expect(query.adults).toBe(1);
  });

  it.each<[string, string, string]>([
    ['children', '10', 'Children must be a whole number from 0 to 9.'],
    ['children', '-1', 'Children must be a whole number from 0 to 9.'],
    ['infants', '10', 'Infants must be a whole number from 0 to 9.'],
  ])('rejects %s of %s', (field, value, message) => {
    const { query, errors } = flights({ [field]: value, adults: '9' });
    expect(errors[field as 'children' | 'infants']).toBe(message);
    expect(query[field as 'children' | 'infants']).toBe(0);
  });

  it('accepts zero children and infants', () => {
    const { query, errors } = flights({ children: '0', infants: '0' });
    expect(query.children).toBe(0);
    expect(errors).toEqual({});
  });

  it('rejects more infants than adults and resets infants', () => {
    const { query, errors } = flights({ adults: '1', infants: '2' });
    expect(errors.infants).toBe('Each infant needs an adult.');
    expect(query.infants).toBe(0);
  });

  it('allows as many infants as adults', () => {
    const { query, errors } = flights({ adults: '2', infants: '2' });
    expect(query.infants).toBe(2);
    expect(errors).toEqual({});
  });

  it.each<[string, string]>([
    ['business', 'BUSINESS'],
    ['Premium_Economy', 'PREMIUM_ECONOMY'],
    ['FIRST', 'FIRST'],
  ])('reads the cabin %s case-insensitively', (value, expected) => {
    expect(flights({ cabinClass: value }).query.cabinClass).toBe(expected);
  });

  it.each<[string]>([[''], ['any'], ['ANY']])(
    'treats the cabin "%s" as no cabin without an error',
    (cabinClass) => {
      const { query, errors } = flights({ cabinClass });
      expect(query.cabinClass).toBeUndefined();
      expect(errors).toEqual({});
    },
  );

  it('rejects an unknown cabin', () => {
    const { query, errors } = flights({ cabinClass: 'LUXURY' });
    expect(errors.cabinClass).toBe('Choose a cabin from the list.');
    expect(query.cabinClass).toBeUndefined();
  });

  it('reads page and returnPage independently', () => {
    const { query } = flights({ page: '2', returnPage: '4' });
    expect(query.page).toBe(2);
    expect(query.returnPage).toBe(4);
  });
});

describe('API queries', () => {
  it('toHotelsApiQuery keeps the four fields', () => {
    expect(
      toHotelsApiQuery({ group: 2, guests: 3, rooms: 1, page: 4 }),
    ).toEqual({ group: 2, guests: 3, rooms: 1, page: 4 });
  });

  it('toFlightsApiQuery omits undefined values and returnPage for one way', () => {
    const query = parseFlightsQuery({}).query;
    const api = toFlightsApiQuery(query);
    expect(api).toEqual({
      tripType: 'ONE_WAY',
      adults: 1,
      children: 0,
      infants: 0,
      page: 1,
    });
    expect('returnPage' in api).toBe(false);
  });

  it('toFlightsApiQuery includes set values and returnPage for a round trip', () => {
    const query: FlightsQuery = {
      origin: 'CAI',
      tripType: 'ROUND_TRIP',
      departureDate: '2028-03-01',
      returnDate: '2028-03-09',
      adults: 2,
      children: 1,
      infants: 0,
      cabinClass: 'BUSINESS',
      page: 2,
      returnPage: 3,
    };
    expect(toFlightsApiQuery(query)).toEqual({
      origin: 'CAI',
      tripType: 'ROUND_TRIP',
      departureDate: '2028-03-01',
      returnDate: '2028-03-09',
      adults: 2,
      children: 1,
      infants: 0,
      cabinClass: 'BUSINESS',
      page: 2,
      returnPage: 3,
    });
  });
});

describe('page URLs', () => {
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
    expect(itineraryFlightsHref('a/b')).toBe('/itineraries/mine/a%2Fb/flights');
  });

  it('flights href with no query has no question mark', () => {
    expect(itineraryFlightsHref('abc')).toBe('/itineraries/mine/abc/flights');
  });

  it('flights href omits defaults and undefined values', () => {
    const href = itineraryFlightsHref('abc', {
      tripType: 'ONE_WAY',
      adults: 1,
      children: 0,
      infants: 0,
      page: 1,
      returnPage: 1,
      origin: undefined,
    });
    expect(href).toBe('/itineraries/mine/abc/flights');
  });

  it('flights href includes non-default values', () => {
    const params = queryOf(
      itineraryFlightsHref('abc', {
        origin: 'CAI',
        tripType: 'ROUND_TRIP',
        departureDate: '2028-03-01',
        returnDate: '2028-03-09',
        adults: 2,
        children: 1,
        infants: 1,
        cabinClass: 'FIRST',
        page: 2,
        returnPage: 3,
      }),
    );
    expect(Object.fromEntries(params)).toEqual({
      origin: 'CAI',
      tripType: 'ROUND_TRIP',
      departureDate: '2028-03-01',
      returnDate: '2028-03-09',
      adults: '2',
      children: '1',
      infants: '1',
      cabinClass: 'FIRST',
      page: '2',
      returnPage: '3',
    });
  });
});

describe('nightsBetween', () => {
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
