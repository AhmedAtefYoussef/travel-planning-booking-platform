import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { Schemas } from '@/shared/api/types';
import { addDays, optimisticMove } from '../model/day-plan';
import type { Itinerary, ItineraryDay } from '../model/days';
import { DayPlanner } from './day-planner';

/** A plain function rather than vi.fn: a vi.fn that returned a rejection failed this test in this setup. */
const { moveDay } = vi.hoisted(() => ({ moveDay: vi.fn() }));
const budget = vi.hoisted(() => ({
  calls: [] as string[],
  answer: (): Promise<unknown> => Promise.resolve(null),
}));

vi.mock('../api/group-totals-api', () => ({
  getBudgetSummary: (id: string) => {
    budget.calls.push(id);
    return budget.answer();
  },
}));
vi.mock('../api/itineraries-api', () => ({
  addDay: vi.fn(),
  deleteDay: vi.fn(),
  moveDay,
  updateDay: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function day(n: number, cityId: string): ItineraryDay {
  return {
    id: `d${n}`,
    dayNumber: n,
    date: addDays('2027-03-30', n - 1),
    cityId,
    cityName: cityId,
    notes: '',
    activities: [],
  };
}

/** Two cities; the Cairo group costs in EGP and USD, the Luxor group in EGP only. */
function itinerary(): Itinerary {
  const base: Itinerary = {
    id: 'it',
    ownerId: 'u',
    title: 'Trip',
    countries: ['EG'],
    startDate: '2027-03-30',
    endDate: null,
    visibility: 'PRIVATE',
    dayCount: 2,
    days: [day(1, 'Cairo'), day(2, 'Luxor')],
    cityGroups: [],
    clonedFrom: null,
    createdAt: '',
    updatedAt: '',
  };
  const built = optimisticMove(base, { dayId: 'd1', position: 1 });
  built.cityGroups[0].subtotals = [
    { currency: 'EGP', amountMinor: 500000 },
    { currency: 'USD', amountMinor: 10000 },
  ];
  built.cityGroups[1].subtotals = [{ currency: 'EGP', amountMinor: 250000 }];
  return built;
}

const summary = {
  itineraryId: 'it',
  currency: 'EUR',
  totalMinor: 200000,
  byCategory: {},
  byDay: [],
  byCityGroup: [
    { fromDay: 1, toDay: 1, totalMinor: 143900 },
    { fromDay: 2, toDay: 2, totalMinor: 56100 },
  ],
  rateDate: '2026-11-16',
  rates: [],
} as unknown as Schemas['BudgetSummaryDto'];

function renderPlanner() {
  return render(
    <DayPlanner
      itinerary={itinerary()}
      cities={[]}
      countryNames={{ EG: 'Egypt' }}
      countryCurrency={{ EG: 'EGP' }}
      currencies={[]}
    />,
  );
}

const subtotalLines = () =>
  screen.getAllByText(/Subtotal:/).map((el) => el.parentElement?.textContent);

describe('DayPlanner group subtotals in the preferred currency (ITN-18)', () => {
  beforeEach(() => {
    budget.calls.length = 0;
  });

  it('shows each group once, in the preferred currency, with the rate date', async () => {
    budget.answer = () => Promise.resolve(summary);
    renderPlanner();
    await waitFor(() => expect(subtotalLines()[0]).toContain('€1,439.00'));
    expect(subtotalLines()[1]).toContain('€561.00');
    expect(subtotalLines()[0]).toContain('rates of 2026-11-16');
    expect(subtotalLines().join(' ')).not.toContain('EGP');
    expect(budget.calls).toEqual(['it']);
  });

  it('keeps the per-currency amounts when the budget cannot be loaded (503, no cached rate)', async () => {
    const failure = new ApiError({
      status: 503,
      code: 'EXCHANGE_RATE_UNAVAILABLE',
      message: 'No exchange rate',
    });
    budget.answer = () => Promise.reject(failure);
    renderPlanner();
    await waitFor(() => expect(budget.calls.length).toBeGreaterThan(0));
    expect(subtotalLines()[0]).toContain('EGP');
    expect(subtotalLines()[0]).toContain('$100.00');
    expect(subtotalLines()[0]).not.toContain('€');
  });

  it('keeps the per-currency amounts for a group the budget does not list', async () => {
    budget.answer = () =>
      Promise.resolve({
        ...summary,
        byCityGroup: [{ fromDay: 1, toDay: 1, totalMinor: 143900 }],
      });
    renderPlanner();
    await waitFor(() => expect(subtotalLines()[0]).toContain('€1,439.00'));
    expect(subtotalLines()[1]).toContain('EGP');
  });

  it('asks again after an edit: the old converted amount goes away and the new one shows', async () => {
    const edited = itinerary();
    edited.cityGroups[0].subtotals = [{ currency: 'EGP', amountMinor: 900000 }];
    moveDay.mockResolvedValue(edited);
    budget.answer = () => Promise.resolve(summary);
    renderPlanner();
    await waitFor(() => expect(subtotalLines()[0]).toContain('€1,439.00'));
    expect(budget.calls).toHaveLength(1);

    budget.answer = () =>
      Promise.resolve({
        ...summary,
        byCityGroup: [
          { fromDay: 1, toDay: 1, totalMinor: 215000 },
          { fromDay: 2, toDay: 2, totalMinor: 56100 },
        ],
      });
    await userEvent.click(
      screen.getByRole('button', { name: 'Move Day 2 up' }),
    );
    await waitFor(() =>
      expect(subtotalLines().join(' ')).toContain('€2,150.00'),
    );
    expect(subtotalLines().join(' ')).not.toContain('€1,439.00');
    expect(budget.calls.length).toBeGreaterThan(1);
  });
});
