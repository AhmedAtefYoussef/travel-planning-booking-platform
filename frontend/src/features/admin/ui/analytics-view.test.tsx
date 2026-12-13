import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseAnalyticsQuery } from '../model/analytics-filters';
import type { AdminAnalytics, AnalyticsResult } from '../model/types';
import { AnalyticsView } from './analytics-view';

const TODAY = '2028-03-10';
const query = parseAnalyticsQuery({}, TODAY);

const data: AdminAnalytics = {
  from: '2028-02-10',
  to: TODAY,
  currency: 'USD',
  totals: {
    bookings: 3,
    cancelled: 1,
    grossMinor: 150_000,
    refundedMinor: 40_000,
    netMinor: 110_000,
  },
  providers: [
    {
      type: 'HOTEL',
      id: 'h1',
      name: 'Nile Palace',
      bookings: 1,
      cancelled: 0,
      grossMinor: 70_000,
      refundedMinor: 0,
      netMinor: 70_000,
    },
    {
      type: 'AIRLINE',
      id: 'a1',
      name: 'Nile Air',
      bookings: 2,
      cancelled: 1,
      grossMinor: 80_000,
      refundedMinor: 40_000,
      netMinor: 40_000,
    },
  ],
};
const ok = (d: AdminAnalytics): AnalyticsResult => ({ ok: true, data: d });

describe('AnalyticsView (BON-01)', () => {
  it('shows the period totals and one row per provider', () => {
    render(<AnalyticsView query={query} result={ok(data)} />);
    expect(screen.getByLabelText('Paid from')).toHaveValue('2028-02-10');
    expect(screen.getByLabelText('Paid until')).toHaveValue(TODAY);
    expect(screen.getByText('Net revenue', { selector: 'dt' })).toBeVisible();
    expect(screen.getByText('$1,100.00')).toBeVisible();
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent('Nile Palace');
    expect(rows[1]).toHaveTextContent('Hotel');
    expect(rows[2]).toHaveTextContent('Nile Air');
    expect(rows[2]).toHaveTextContent('Airline');
    expect(rows[2]).toHaveTextContent('$400.00');
  });

  it('says so when nothing was paid in the period', () => {
    render(
      <AnalyticsView
        query={query}
        result={ok({
          ...data,
          totals: {
            ...data.totals,
            bookings: 0,
            cancelled: 0,
            grossMinor: 0,
            refundedMinor: 0,
            netMinor: 0,
          },
          providers: [],
        })}
      />,
    );
    expect(screen.getByText('No paid bookings in this period')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows a backwards period error without calling the API', () => {
    render(
      <AnalyticsView
        query={parseAnalyticsQuery(
          { from: '2028-02-01', to: '2028-01-01' },
          TODAY,
        )}
        result={null}
      />,
    );
    expect(
      screen.getByText('The end date must be on or after the start date.'),
    ).toBeVisible();
    expect(screen.queryByLabelText('Analytics')).not.toBeInTheDocument();
  });

  it('shows an API error next to the field and a retry for other failures', () => {
    const { rerender } = render(
      <AnalyticsView
        query={query}
        result={{
          ok: false,
          status: 400,
          message: 'Validation failed',
          fieldErrors: { to: 'the period can be at most 366 days' },
        }}
      />,
    );
    expect(
      screen.getByText('the period can be at most 366 days'),
    ).toBeVisible();
    rerender(
      <AnalyticsView
        query={query}
        result={{
          ok: false,
          status: 500,
          message: 'Server error',
          fieldErrors: {},
        }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/admin/analytics?from=2028-02-10&to=2028-03-10',
    );
  });
});
