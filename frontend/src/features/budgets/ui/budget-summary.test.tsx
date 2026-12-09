import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../api/budgets.server';
import { BudgetSummaryView } from './budget-summary';
import { CurrencyForm } from './currency-form';

const zero = {
  FOOD: 0,
  ACCOMMODATION: 0,
  IN_CITY_TRANSPORT: 0,
  ACTIVITIES: 0,
  INTERCITY_TRANSPORT: 0,
};

const summary = (over: Partial<BudgetSummary> = {}): BudgetSummary => ({
  itineraryId: 'it1',
  currency: 'USD',
  totalMinor: 15000,
  byCategory: { ...zero, FOOD: 5000, INTERCITY_TRANSPORT: 10000 },
  byDay: [
    {
      dayId: 'd1',
      order: 1,
      date: '2026-12-10',
      cityId: 'cai',
      byCategory: { ...zero, FOOD: 5000 },
      totalMinor: 5000,
    },
    {
      dayId: 'd2',
      order: 2,
      date: '2026-12-11',
      cityId: 'asw',
      byCategory: { ...zero, INTERCITY_TRANSPORT: 10000 },
      totalMinor: 10000,
    },
  ],
  byCityGroup: [
    {
      cityId: 'cai',
      fromDay: 1,
      toDay: 1,
      dayCount: 1,
      fromDate: '2026-12-10',
      toDate: '2026-12-10',
      byCategory: zero,
      totalMinor: 5000,
    },
    {
      cityId: 'asw',
      fromDay: 2,
      toDay: 2,
      dayCount: 1,
      fromDate: '2026-12-11',
      toDate: '2026-12-11',
      byCategory: zero,
      totalMinor: 10000,
    },
  ],
  rateDate: '2026-12-08',
  rates: [
    { from: 'EGP', rate: 0.0192, rateDate: '2026-12-08' },
    { from: 'EUR', rate: 1.0869565217391304, rateDate: '2026-12-08' },
  ],
  ...over,
});

const cityNames = new Map([['cai', 'Cairo']]);

describe('BudgetSummaryView (ITN-14, ITN-18)', () => {
  it('shows the converted total with the rate date and the rates used', () => {
    render(<BudgetSummaryView summary={summary()} cityNames={cityNames} />);
    expect(screen.getAllByText('$150.00')[0]).toBeInTheDocument();
    expect(screen.getByText(/Dec 8, 2026/)).toHaveAttribute(
      'datetime',
      '2026-12-08',
    );
    expect(
      within(
        screen.getByRole('list', { name: 'Exchange rates used' }),
      ).getByText('1 EGP = 0.0192 USD'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 EUR = 1.08696 USD')).toBeInTheDocument();
  });

  it('breaks the total down by category, including intercity transport', () => {
    render(<BudgetSummaryView summary={summary()} cityNames={cityNames} />);
    const table = screen.getByRole('table', { name: 'By category' });
    expect(
      within(table).getByRole('row', { name: 'Food $50.00' }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole('row', { name: 'Intercity transport $100.00' }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole('row', { name: 'Total $150.00' }),
    ).toBeInTheDocument();
  });

  it('breaks it down by city and by day, naming known cities', () => {
    render(<BudgetSummaryView summary={summary()} cityNames={cityNames} />);
    const byCity = screen.getByRole('table', { name: 'By city' });
    expect(
      within(byCity).getByRole('row', { name: /^Cairo Day 1/ }),
    ).toBeInTheDocument();
    const byDay = screen.getByRole('table', { name: 'By day' });
    expect(
      within(byDay).getByRole('row', {
        name: /^Day 2 .*Dec 11, 2026 asw \$100\.00$/,
      }),
    ).toBeInTheDocument();
  });

  it('says nothing was converted when every amount is already in the currency', () => {
    render(
      <BudgetSummaryView
        summary={summary({ rateDate: null, rates: [] })}
        cityNames={cityNames}
      />,
    );
    expect(
      screen.getByText(/already in USD; nothing was converted/),
    ).toBeInTheDocument();
  });

  it('shows a friendly empty state when there are no costs yet', () => {
    render(
      <BudgetSummaryView
        summary={summary({ totalMinor: 0 })}
        cityNames={cityNames}
      />,
    );
    expect(screen.getByText('No costs yet')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('CurrencyForm (ITN-18)', () => {
  const currencies = [
    { code: 'EGP', name: 'Egyptian pound', minorUnits: 2 },
    { code: 'USD', name: 'US dollar', minorUnits: 2 },
  ];

  it('submits ?currency= to the page, with the shown currency selected', () => {
    const { container } = render(
      <CurrencyForm
        action="/itineraries/mine/it1/budget"
        currencies={currencies}
        current="USD"
      />,
    );
    const form = container.querySelector('form');
    expect(form).toHaveAttribute('method', 'get');
    expect(form).toHaveAttribute('action', '/itineraries/mine/it1/budget');
    const select = screen.getByRole('combobox', { name: 'Show amounts in' });
    expect(select).toHaveAttribute('name', 'currency');
    expect(select).toHaveValue('USD');
  });

  it('still offers the shown currency when the list could not be loaded', () => {
    render(<CurrencyForm action="/x" currencies={[]} current="EUR" />);
    expect(
      screen.getByRole('combobox', { name: 'Show amounts in' }),
    ).toHaveValue('EUR');
  });
});
