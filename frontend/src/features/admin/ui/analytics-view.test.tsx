import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseAnalyticsQuery } from '../model/analytics-filters';
import type { AdminAnalytics, AnalyticsResult } from '../model/types';
import { AnalyticsView } from './analytics-view';

const data: AdminAnalytics = {
  period: { from: '2028-06-01', to: '2028-06-03' },
  type: null,
  currency: 'USD',
  totals: {
    bookingsCount: 3,
    cancelledCount: 1,
    grossRevenueMinor: 750_000,
    refundedMinor: 100_000,
    netRevenueMinor: 650_000,
  },
  providers: [
    {
      providerId: 'h1',
      name: 'Nile Hotel',
      type: 'HOTEL',
      currency: 'USD',
      bookingsCount: 1,
      cancelledCount: 0,
      grossRevenueMinor: 450_000,
      refundedMinor: 0,
      netRevenueMinor: 450_000,
    },
    {
      providerId: 'a1',
      name: 'Nile Air',
      type: 'AIRLINE',
      currency: 'USD',
      bookingsCount: 2,
      cancelledCount: 1,
      grossRevenueMinor: 300_000,
      refundedMinor: 100_000,
      netRevenueMinor: 200_000,
    },
  ],
  daily: [
    { date: '2028-06-01', bookings: 0, netRevenueMinor: 0 },
    { date: '2028-06-02', bookings: 1, netRevenueMinor: 100_000 },
    { date: '2028-06-03', bookings: 2, netRevenueMinor: 550_000 },
  ],
};

const view = (result: AnalyticsResult, query = {}) =>
  render(<AnalyticsView query={parseAnalyticsQuery(query)} result={result} />);

describe('AnalyticsView (BON-01)', () => {
  it('shows KPI tiles, the provider table in the given order and a bar per day', () => {
    view({ ok: true, data });
    expect(
      screen.getByText('Net revenue', { selector: 'dt' }).nextSibling,
    ).toHaveTextContent('$6,500.00');
    expect(
      screen.getByText('Bookings', { selector: 'dt' }).nextSibling,
    ).toHaveTextContent('3');
    const rows = within(
      screen.getByRole('table', { name: /providers/i }),
    ).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Nile Hotel');
    expect(rows[2]).toHaveTextContent('Nile Air');
    expect(screen.getAllByTestId('daily-bar')).toHaveLength(3);
    expect(
      screen.getByRole('img', { name: /Daily net revenue, 3 days/ }),
    ).toBeInTheDocument();
  });

  it('keeps the form values and offers the provider types', () => {
    view({ ok: true, data }, { type: 'hotel', from: '2028-06-01' });
    expect(screen.getByLabelText('From')).toHaveValue('2028-06-01');
    expect(screen.getByLabelText('Provider type')).toHaveValue('hotel');
  });

  it('says so when nothing was captured in the period', () => {
    view({ ok: true, data: { ...data, providers: [], daily: [] } });
    expect(
      screen.getByRole('heading', { name: 'No payments in this period' }),
    ).toBeInTheDocument();
  });

  it('shows an error with a way to retry when the API fails', () => {
    view({
      ok: false,
      status: 500,
      message: 'Something went wrong on our side.',
      fieldErrors: {},
    });
    expect(
      screen.getByText('Something went wrong on our side.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/admin/analytics',
    );
  });

  it('shows the range error next to the "to" field', () => {
    view({ ok: true, data }, { from: '2028-06-10', to: '2028-06-01' });
    expect(
      screen.getByText('The end date must be on or after the start date.'),
    ).toBeInTheDocument();
  });
});
