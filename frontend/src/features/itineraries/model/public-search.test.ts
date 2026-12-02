import { describe, expect, it } from 'vitest';
import {
  hasFilters,
  parsePublicSearch,
  publicItineraryTag,
  publicSearchHref,
  toSearchQuery,
  type PublicSearch,
} from './public-search';

type Params = Parameters<typeof parsePublicSearch>[0];

const parseSearch = (params: Params) => parsePublicSearch(params).search;
const queryOf = (href: string) => new URL(href, 'http://x').searchParams;

describe('parsePublicSearch', () => {
  it('returns page 1 and no errors for empty params', () => {
    expect(parsePublicSearch({})).toEqual({
      search: { page: 1 },
      errors: {},
      raw: { q: '', country: '', city: '', minDays: '', maxDays: '' },
    });
  });

  it('keeps the typed value of an invalid filter so it can be shown again', () => {
    const { search, errors, raw } = parsePublicSearch({ minDays: ' 99 ' });
    expect(search.minDays).toBeUndefined();
    expect(errors.minDays).toBeDefined();
    expect(raw.minDays).toBe('99');
  });

  it('trims q', () => {
    expect(parseSearch({ q: '  nile cruise  ' }).q).toBe('nile cruise');
  });

  it('rejects a q of 101 characters', () => {
    const { search, errors } = parsePublicSearch({ q: 'a'.repeat(101) });
    expect(errors.q).toBeDefined();
    expect(search.q).toBeUndefined();
  });

  it('keeps a q of exactly 100 characters', () => {
    const q = 'a'.repeat(100);
    const { search, errors } = parsePublicSearch({ q });
    expect(search.q).toBe(q);
    expect(errors.q).toBeUndefined();
  });

  it('upper-cases the country', () => {
    expect(parseSearch({ country: 'eg' }).country).toBe('EG');
  });

  it.each<[string, string]>([
    ['lower-case any', 'any'],
    ['upper-case ANY', 'ANY'],
  ])('ignores a country of %s without an error', (_label, country) => {
    const { search, errors } = parsePublicSearch({ country });
    expect(search.country).toBeUndefined();
    expect(errors.country).toBeUndefined();
  });

  it('reports a three-letter country', () => {
    const { search, errors } = parsePublicSearch({ country: 'EGY' });
    expect(errors.country).toBeDefined();
    expect(search.country).toBeUndefined();
  });

  it('lower-cases the city', () => {
    expect(parseSearch({ city: 'Cairo' }).city).toBe('cairo');
  });

  it('ignores a city of any without an error', () => {
    const { search, errors } = parsePublicSearch({ city: 'any' });
    expect(search.city).toBeUndefined();
    expect(errors.city).toBeUndefined();
  });

  it.each<[string, string]>([
    ['a space', 'new york'],
    ['a slash', 'a/b'],
  ])('reports a city with %s', (_label, city) => {
    const { search, errors } = parsePublicSearch({ city });
    expect(errors.city).toBeDefined();
    expect(search.city).toBeUndefined();
  });

  it('parses minDays', () => {
    expect(parseSearch({ minDays: '3' }).minDays).toBe(3);
  });

  it('parses maxDays', () => {
    expect(parseSearch({ maxDays: '60' }).maxDays).toBe(60);
  });

  it.each<[string, string]>([
    ['zero', '0'],
    ['above the maximum', '61'],
    ['a decimal', '2.5'],
    ['not a number', 'x'],
  ])('reports minDays that is %s', (_label, minDays) => {
    const { search, errors } = parsePublicSearch({ minDays });
    expect(errors.minDays).toMatch(/1 to 60/);
    expect(search.minDays).toBeUndefined();
  });

  it.each<[string, string]>([
    ['zero', '0'],
    ['above the maximum', '61'],
    ['a decimal', '2.5'],
    ['not a number', 'x'],
  ])('reports maxDays that is %s', (_label, maxDays) => {
    const { search, errors } = parsePublicSearch({ maxDays });
    expect(errors.maxDays).toMatch(/1 to 60/);
    expect(search.maxDays).toBeUndefined();
  });

  it('drops maxDays below minDays and keeps minDays', () => {
    const { search, errors } = parsePublicSearch({
      minDays: '5',
      maxDays: '3',
    });
    expect(errors.maxDays).toMatch(/less than minimum/);
    expect(search.minDays).toBe(5);
    expect(search.maxDays).toBeUndefined();
  });

  it('accepts equal minDays and maxDays', () => {
    const { search, errors } = parsePublicSearch({
      minDays: '4',
      maxDays: '4',
    });
    expect(errors).toEqual({});
    expect(search).toEqual({ page: 1, minDays: 4, maxDays: 4 });
  });

  it('uses the first element of array values', () => {
    expect(parseSearch({ q: ['first', 'second'] }).q).toBe('first');
  });

  it('parses a valid page', () => {
    expect(parseSearch({ page: '2' }).page).toBe(2);
  });

  it('falls back to page 1 for an invalid page', () => {
    expect(parseSearch({ page: 'abc' }).page).toBe(1);
  });
});

describe('hasFilters', () => {
  it('is false when only the page is set', () => {
    expect(hasFilters({ page: 3 })).toBe(false);
  });

  it.each<[string, PublicSearch]>([
    ['q', { page: 1, q: 'nile' }],
    ['country', { page: 1, country: 'EG' }],
    ['city', { page: 1, city: 'cairo' }],
    ['minDays', { page: 1, minDays: 2 }],
    ['maxDays', { page: 1, maxDays: 9 }],
  ])('is true when %s is set', (_field, search) => {
    expect(hasFilters(search)).toBe(true);
  });
});

describe('publicSearchHref', () => {
  it('is the bare route with no filters on page 1', () => {
    expect(publicSearchHref({ page: 1 })).toBe('/itineraries');
  });

  it('adds page for pages after the first', () => {
    const href = publicSearchHref({ page: 1 }, 2);
    expect(href.startsWith('/itineraries?')).toBe(true);
    expect(queryOf(href).get('page')).toBe('2');
  });

  it('serializes every filter', () => {
    const params = queryOf(
      publicSearchHref(
        {
          page: 1,
          q: 'nile',
          country: 'EG',
          city: 'cairo',
          minDays: 2,
          maxDays: 9,
        },
        3,
      ),
    );
    expect(Object.fromEntries(params)).toEqual({
      q: 'nile',
      country: 'EG',
      city: 'cairo',
      minDays: '2',
      maxDays: '9',
      page: '3',
    });
  });

  it('omits page on page 1', () => {
    const params = queryOf(publicSearchHref({ page: 1, q: 'nile' }, 1));
    expect(params.has('page')).toBe(false);
    expect(params.get('q')).toBe('nile');
  });

  it('encodes q and round-trips it through parsePublicSearch', () => {
    const q = 'sun & sand / more';
    const href = publicSearchHref({ page: 1, q });
    expect(href).not.toContain(' ');
    expect(href).not.toContain('&sand');
    const params = queryOf(href);
    expect(params.get('q')).toBe(q);
    expect(parsePublicSearch(Object.fromEntries(params)).search.q).toBe(q);
  });
});

describe('toSearchQuery', () => {
  it('includes only the page when no filters are set', () => {
    expect(Object.keys(toSearchQuery({ page: 2 }))).toEqual(['page']);
  });

  it('includes every set filter and the page', () => {
    expect(
      toSearchQuery({
        page: 2,
        q: 'nile',
        country: 'EG',
        city: 'cairo',
        minDays: 1,
        maxDays: 5,
      }),
    ).toEqual({
      page: 2,
      q: 'nile',
      country: 'EG',
      city: 'cairo',
      minDays: 1,
      maxDays: 5,
    });
  });

  it('omits undefined values', () => {
    const keys = Object.keys(
      toSearchQuery({
        page: 1,
        q: undefined,
        country: 'EG',
        city: undefined,
        minDays: undefined,
        maxDays: 4,
      }),
    ).sort();
    expect(keys).toEqual(['country', 'maxDays', 'page']);
  });
});

describe('publicItineraryTag', () => {
  it('prefixes the id', () => {
    expect(publicItineraryTag('abc')).toBe('itinerary-abc');
  });
});
