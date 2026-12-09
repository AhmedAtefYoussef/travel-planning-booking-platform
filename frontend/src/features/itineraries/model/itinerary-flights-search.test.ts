import { describe, expect, it } from 'vitest';
import {
  itineraryFlightsHref,
  itineraryFlightsPath,
  parseFlightsQuery,
  toFlightsApiQuery,
  type FlightsQuery,
} from './itinerary-search';

const queryOf = (href: string) => new URL(href, 'http://x').searchParams;
const flights = (params: Record<string, string | string[]>) =>
  parseFlightsQuery(params);

describe('parseFlightsQuery (ITN-26)', () => {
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

describe('toFlightsApiQuery (ITN-26)', () => {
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

describe('flight page URLs (ITN-26)', () => {
  it('encodes the itinerary id', () => {
    expect(itineraryFlightsHref('a/b')).toBe('/itineraries/mine/a%2Fb/flights');
  });

  it('flights path is the form action: the page without a query', () => {
    expect(itineraryFlightsPath('a/b')).toBe('/itineraries/mine/a%2Fb/flights');
    expect(itineraryFlightsHref('abc', { origin: 'CAI' })).toBe(
      `${itineraryFlightsPath('abc')}?origin=CAI`,
    );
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
