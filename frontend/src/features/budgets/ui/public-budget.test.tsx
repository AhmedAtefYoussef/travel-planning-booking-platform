import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { BudgetSummary } from '../api/budgets.server';
import { PublicBudget } from './public-budget';

const auth = vi.hoisted(() => ({
  state: { status: 'guest', user: null } as {
    status: string;
    user: { preferredCurrency?: string } | null;
  },
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ state: auth.state }) }));
const fetchPublicBudget = vi.hoisted(() => vi.fn());
vi.mock('../api/public-budget-api', () => ({ fetchPublicBudget }));

const zero = {
  FOOD: 0,
  ACCOMMODATION: 0,
  IN_CITY_TRANSPORT: 0,
  ACTIVITIES: 0,
  INTERCITY_TRANSPORT: 0,
};
const summary = (currency: string, totalMinor: number): BudgetSummary => ({
  itineraryId: 'it1',
  currency,
  totalMinor,
  byCategory: { ...zero, FOOD: totalMinor },
  byDay: [],
  byCityGroup: [],
  rateDate: '2026-12-08',
  rates: [{ from: 'EGP', rate: 0.02, rateDate: '2026-12-08' }],
});
const currencies = [
  { code: 'USD', name: 'US Dollar', minorUnits: 2 },
  { code: 'EUR', name: 'Euro', minorUnits: 2 },
];

function setup() {
  return render(
    <PublicBudget
      itineraryId="it1"
      initial={summary('USD', 10000)}
      currencies={currencies}
      cityNames={{}}
    />,
  );
}

beforeEach(() => {
  fetchPublicBudget.mockReset();
  auth.state = { status: 'guest', user: null };
});

describe('PublicBudget (ITN-18, ITN-21)', () => {
  it('shows the converted total and the date of the exchange rates', () => {
    setup();
    expect(screen.getAllByText('$100.00')[0]).toBeInTheDocument();
    expect(screen.getByText(/exchange rates of/i)).toBeInTheDocument();
    expect(fetchPublicBudget).not.toHaveBeenCalled();
  });

  it('converts to another currency picked by the visitor', async () => {
    fetchPublicBudget.mockResolvedValue(summary('EUR', 9000));
    setup();
    await userEvent.selectOptions(
      screen.getByLabelText('Show amounts in'),
      'EUR',
    );
    expect(fetchPublicBudget).toHaveBeenCalledWith('it1', 'EUR');
    expect((await screen.findAllByText(/€\s?90\.00/)).length).toBeGreaterThan(
      0,
    );
  });

  it('shows a signed-in visitor their preferred currency', async () => {
    auth.state = {
      status: 'authenticated',
      user: { preferredCurrency: 'EUR' },
    };
    fetchPublicBudget.mockResolvedValue(summary('EUR', 9000));
    setup();
    await waitFor(() =>
      expect(fetchPublicBudget).toHaveBeenCalledWith('it1', 'EUR'),
    );
    expect((await screen.findAllByText(/€\s?90\.00/)).length).toBeGreaterThan(
      0,
    );
  });

  it('keeps the shown budget and explains a failed conversion', async () => {
    fetchPublicBudget.mockRejectedValue(
      new ApiError({
        status: 503,
        code: 'UNKNOWN',
        message: 'No exchange rate yet.',
        fieldErrors: {},
      }),
    );
    setup();
    await userEvent.selectOptions(
      screen.getByLabelText('Show amounts in'),
      'EUR',
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByText('$100.00')[0]).toBeInTheDocument();
  });
});
