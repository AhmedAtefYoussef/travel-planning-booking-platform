import { describe, expect, it } from 'vitest';
import { chartGeometry } from './analytics-chart';
import {
  TOO_LONG_ERROR,
  analyticsHref,
  parseAnalyticsQuery,
} from './analytics-filters';
import { RANGE_ERROR } from './search-params';

describe('parseAnalyticsQuery (BON-01)', () => {
  it('has no filters by default (the API then uses the last 30 days)', () => {
    expect(parseAnalyticsQuery({})).toEqual({ filters: {}, apiFilters: {} });
  });

  it('keeps valid values and drops invalid ones', () => {
    const parsed = parseAnalyticsQuery({
      type: 'hotel',
      from: '2028-06-01',
      to: '2028-02-31',
    });
    expect(parsed.filters).toEqual({ type: 'hotel', from: '2028-06-01' });
    expect(parseAnalyticsQuery({ type: 'bus' }).filters).toEqual({});
  });

  it('drops a backwards range from the API call and explains it', () => {
    const parsed = parseAnalyticsQuery({
      type: 'airline',
      from: '2028-06-10',
      to: '2028-06-01',
    });
    expect(parsed.rangeError).toBe(RANGE_ERROR);
    expect(parsed.apiFilters).toEqual({ type: 'airline' });
    expect(parsed.filters.from).toBe('2028-06-10');
  });

  it('accepts exactly 366 days and rejects 367', () => {
    expect(
      parseAnalyticsQuery({ from: '2027-12-31', to: '2028-12-30' }).rangeError,
    ).toBeUndefined();
    expect(
      parseAnalyticsQuery({ from: '2027-12-31', to: '2028-12-31' }).rangeError,
    ).toBe(TOO_LONG_ERROR);
  });

  it('builds links without empty values', () => {
    expect(analyticsHref()).toBe('/admin/analytics');
    expect(analyticsHref({ type: 'hotel', from: '2028-06-01' })).toBe(
      '/admin/analytics?type=hotel&from=2028-06-01',
    );
  });
});

describe('chartGeometry (BON-01)', () => {
  const day = (date: string, netRevenueMinor: number) => ({
    date,
    bookings: 0,
    netRevenueMinor,
  });

  it('scales bars to the tallest day and sits them on the baseline', () => {
    const { bars, baseline } = chartGeometry(
      [day('2028-06-01', 100), day('2028-06-02', 50), day('2028-06-03', 0)],
      300,
      100,
    );
    expect(baseline).toBe(100);
    expect(bars.map((b) => b.height)).toEqual([100, 50, 0]);
    expect(bars[1].y).toBe(50);
    expect(bars[0].x).toBeLessThan(bars[1].x);
  });

  it('draws a negative day below the baseline and copes with no data', () => {
    const { bars, baseline } = chartGeometry(
      [day('2028-06-01', 100), day('2028-06-02', -100)],
      200,
      100,
    );
    expect(baseline).toBe(50);
    expect(bars[1]).toMatchObject({ y: 50, height: 50 });
    expect(chartGeometry([], 200, 100).bars).toEqual([]);
    expect(chartGeometry([day('2028-06-01', 0)], 200, 100).bars[0].height).toBe(
      0,
    );
  });
});
