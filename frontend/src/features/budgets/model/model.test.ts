import { describe, expect, it } from 'vitest';
import { categoryRows } from './categories';
import { parseCurrencyParam } from './currency';
import { budgetPath } from './paths';

describe('budget categories (ITN-14, ITN-16)', () => {
  it('lists every category in display order with its amount', () => {
    expect(
      categoryRows({
        FOOD: 1,
        ACCOMMODATION: 2,
        IN_CITY_TRANSPORT: 3,
        ACTIVITIES: 4,
        INTERCITY_TRANSPORT: 5,
      }),
    ).toEqual([
      { category: 'FOOD', label: 'Food', amountMinor: 1 },
      { category: 'ACCOMMODATION', label: 'Accommodation', amountMinor: 2 },
      {
        category: 'IN_CITY_TRANSPORT',
        label: 'In-city transport',
        amountMinor: 3,
      },
      { category: 'ACTIVITIES', label: 'Activities', amountMinor: 4 },
      {
        category: 'INTERCITY_TRANSPORT',
        label: 'Intercity transport',
        amountMinor: 5,
      },
    ]);
  });
});

describe('currency param (ITN-18)', () => {
  const supported = ['EGP', 'EUR', 'USD'];

  it('accepts a supported code in any case', () => {
    expect(parseCurrencyParam('eur', supported)).toBe('EUR');
    expect(parseCurrencyParam(['USD', 'EGP'], supported)).toBe('USD');
  });

  it('ignores a missing, malformed or unsupported code, so the preferred currency applies', () => {
    expect(parseCurrencyParam(undefined, supported)).toBeUndefined();
    expect(parseCurrencyParam('', supported)).toBeUndefined();
    expect(parseCurrencyParam('EURO', supported)).toBeUndefined();
    expect(parseCurrencyParam('JPY', supported)).toBeUndefined();
  });

  it('passes any 3-letter code on when the supported list is unavailable', () => {
    expect(parseCurrencyParam('jpy', [])).toBe('JPY');
    expect(parseCurrencyParam('12$', [])).toBeUndefined();
  });
});

describe('budget links (FE-13)', () => {
  it('builds the budget page URL, with an optional currency', () => {
    expect(budgetPath('abc')).toBe('/itineraries/mine/abc/budget');
    expect(budgetPath('abc', 'EUR')).toBe(
      '/itineraries/mine/abc/budget?currency=EUR',
    );
    expect(budgetPath('abc', 'EUR', 2)).toBe(
      '/itineraries/mine/abc/budget?currency=EUR&page=2',
    );
    expect(budgetPath('abc', undefined, 3)).toBe(
      '/itineraries/mine/abc/budget?page=3',
    );
    expect(budgetPath('abc', undefined, 1)).toBe(
      '/itineraries/mine/abc/budget',
    );
    expect(budgetPath('abc', 'EUR', 2, 3)).toBe(
      '/itineraries/mine/abc/budget?currency=EUR&page=2&transportPage=3',
    );
    expect(budgetPath('abc', undefined, 1, 2)).toBe(
      '/itineraries/mine/abc/budget?transportPage=2',
    );
  });
});
