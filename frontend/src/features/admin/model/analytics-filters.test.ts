import { describe, expect, it } from 'vitest';
import {
  analyticsHref,
  daysBefore,
  parseAnalyticsQuery,
} from './analytics-filters';
import { RANGE_ERROR } from './search-params';

describe('parseAnalyticsQuery (BON-01)', () => {
  it('defaults to the last 30 days ending today', () => {
    expect(parseAnalyticsQuery({}, '2028-03-10')).toEqual({
      period: { from: '2028-02-10', to: '2028-03-10' },
    });
  });

  it('keeps a valid period and replaces invalid dates with the defaults', () => {
    expect(
      parseAnalyticsQuery(
        { from: '2028-01-01', to: '2028-01-31' },
        '2028-03-10',
      ),
    ).toEqual({ period: { from: '2028-01-01', to: '2028-01-31' } });
    expect(
      parseAnalyticsQuery(
        { from: '2028-02-30', to: ['2028-01-31'] },
        '2028-03-10',
      ),
    ).toEqual({ period: { from: '2028-01-02', to: '2028-01-31' } });
  });

  it('flags a backwards period', () => {
    expect(
      parseAnalyticsQuery(
        { from: '2028-02-01', to: '2028-01-31' },
        '2028-03-10',
      ),
    ).toEqual({
      period: { from: '2028-02-01', to: '2028-01-31' },
      rangeError: RANGE_ERROR,
    });
  });

  it('counts days across months and leap days, and links to a period', () => {
    expect(daysBefore('2028-03-01', 1)).toBe('2028-02-29');
    expect(analyticsHref({ from: '2028-01-01', to: '2028-01-31' })).toBe(
      '/admin/analytics?from=2028-01-01&to=2028-01-31',
    );
  });
});
