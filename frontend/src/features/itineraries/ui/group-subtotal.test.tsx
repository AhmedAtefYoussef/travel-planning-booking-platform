import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CityGroup } from '../model/days';
import { CityGroupHeader } from './itinerary-days-view';

const group: CityGroup = {
  cityId: 'cairo',
  cityName: 'Cairo',
  fromDay: 1,
  toDay: 2,
  startDate: '2027-03-01',
  endDate: '2027-03-02',
  dayCount: 2,
  subtotals: [
    { currency: 'EGP', amountMinor: 500000 },
    { currency: 'USD', amountMinor: 10000 },
  ],
};

describe('city group subtotal (ITN-09, ITN-18)', () => {
  it('shows the raw amounts per currency when there is no conversion', () => {
    render(<CityGroupHeader group={group} />);
    expect(screen.getByText(/Subtotal:/).parentElement).toHaveTextContent(
      'EGP',
    );
    expect(screen.getByText(/Subtotal:/).parentElement).toHaveTextContent(
      '$100.00',
    );
  });

  it('shows one amount in the preferred currency with the rate date when converted', () => {
    render(
      <CityGroupHeader
        group={group}
        converted={{
          amountMinor: 143900,
          currency: 'EUR',
          rateDate: '2026-11-16',
        }}
      />,
    );
    const line = screen.getByText(/Subtotal:/).parentElement!;
    expect(line).toHaveTextContent('€1,439.00');
    expect(line).toHaveTextContent('rates of 2026-11-16');
    expect(line).not.toHaveTextContent('EGP');
    expect(line).not.toHaveTextContent('$100');
  });

  it('omits the rate date when nothing needed converting', () => {
    render(
      <CityGroupHeader
        group={group}
        converted={{ amountMinor: 143900, currency: 'EUR', rateDate: null }}
      />,
    );
    expect(screen.getByText(/Subtotal:/).parentElement).not.toHaveTextContent(
      'rates of',
    );
  });

  it('keeps showing "No costs yet" for a group with no costs, converted or not', () => {
    render(
      <CityGroupHeader
        group={{ ...group, subtotals: [] }}
        converted={{ amountMinor: 0, currency: 'EUR', rateDate: null }}
      />,
    );
    expect(screen.getByText('No costs yet')).toBeInTheDocument();
  });
});
