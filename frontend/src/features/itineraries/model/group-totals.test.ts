import { describe, expect, it } from 'vitest';
import type { Schemas } from '@/shared/api/types';
import { convertedSubtotals, groupKey } from './group-totals';

type Summary = Schemas['BudgetSummaryDto'];

const summary = (over: Partial<Summary> = {}): Summary =>
  ({
    itineraryId: 'i1',
    currency: 'EUR',
    totalMinor: 150000,
    byCategory: {},
    byDay: [],
    byCityGroup: [
      { fromDay: 1, toDay: 2, totalMinor: 100000 },
      { fromDay: 3, toDay: 3, totalMinor: 50000 },
    ],
    rateDate: '2026-11-16',
    rates: [],
    ...over,
  }) as unknown as Summary;

describe('convertedSubtotals (ITN-18)', () => {
  it('maps each group, by its day range, to its total in the preferred currency with the rate date', () => {
    const map = convertedSubtotals(summary());
    expect(map.get(groupKey({ fromDay: 1, toDay: 2 }))).toEqual({
      amountMinor: 100000,
      currency: 'EUR',
      rateDate: '2026-11-16',
    });
    expect(map.get(groupKey({ fromDay: 3, toDay: 3 }))?.amountMinor).toBe(
      50000,
    );
  });

  it('keeps a null rate date when nothing needed converting', () => {
    const map = convertedSubtotals(summary({ rateDate: null }));
    expect(map.get(groupKey({ fromDay: 1, toDay: 2 }))?.rateDate).toBeNull();
  });

  it('returns nothing for a group whose day range is not in the summary', () => {
    const map = convertedSubtotals(summary());
    expect(map.get(groupKey({ fromDay: 2, toDay: 3 }))).toBeUndefined();
  });
});
