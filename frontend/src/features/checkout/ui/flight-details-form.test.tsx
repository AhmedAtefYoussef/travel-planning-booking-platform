import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FlightLeg } from '../api/flight-legs.server';
import { FlightDetailsForm } from './flight-details-form';

const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('../api/checkout-api', () => ({
  holdFlight: vi.fn(),
  quoteFlight: vi.fn(() => new Promise(() => undefined)),
}));

const leg: FlightLeg = {
  flightId: 'f1',
  cabinId: 'c1',
  flightNumber: 'XY100',
  airlineName: 'Nile Air',
  cabinClass: 'ECONOMY',
  from: {
    airport: 'CAI',
    timeZone: 'Africa/Cairo',
    utc: '2099-06-01T08:00:00Z',
  },
  to: {
    airport: 'LHR',
    timeZone: 'Europe/London',
    utc: '2099-06-01T13:00:00Z',
  },
  departureLocalDate: '2099-06-01',
  durationMinutes: 300,
  fareMinor: 20000,
  seatsAvailable: 9,
  freeBags: 1,
  maxKgPerBag: 23,
  extraBaggage: { pricePerBagMinor: 5000, maxExtraBagsPerPassenger: 2 },
};
const selection = {
  outbound: { flightId: 'f1', cabinId: 'c1' },
  counts: { ADULT: 2, CHILD: 0, INFANT: 0 },
};

describe('FLT-19 flight passenger details', () => {
  it('shows the flights, a card per passenger and the fare estimate', () => {
    render(<FlightDetailsForm selection={selection} legs={[leg]} />);
    expect(screen.getByText('CAI → LHR')).toBeInTheDocument();
    expect(screen.getByText('Passenger 1')).toBeInTheDocument();
    expect(screen.getByText('Passenger 2')).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^First name/)).toHaveLength(2);
    // 2 seats x 200.00 until the details are complete (FLT-21).
    expect(screen.getByText('$400.00')).toBeInTheDocument();
    expect(screen.getByText(/Complete the passenger details/)).toBeVisible();
  });

  it('offers extra bags and asks for their weight once a bag is added', async () => {
    const user = userEvent.setup();
    render(<FlightDetailsForm selection={selection} legs={[leg]} />);
    expect(screen.queryByLabelText(/^Extra bags weight/)).toBeNull();
    await user.type(screen.getAllByLabelText('Extra bags')[0], '1');
    expect(screen.getByLabelText(/^Extra bags weight/)).toBeInTheDocument();
  });

  it('flags a passenger whose age differs from the search', async () => {
    const user = userEvent.setup();
    render(<FlightDetailsForm selection={selection} legs={[leg]} />);
    await user.type(
      screen.getAllByLabelText(/^Date of birth/)[0],
      '2098-01-01',
    );
    expect(screen.getByText('Travels as Infant')).toBeInTheDocument();
    expect(screen.getByText(/Your search was for an adult/)).toBeVisible();
  });
});
