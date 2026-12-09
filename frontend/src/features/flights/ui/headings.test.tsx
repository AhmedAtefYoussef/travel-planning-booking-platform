import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FlightDetails as Flight } from '../api/flight.server';
import type { FlightResult } from '../api/search.server';
import { FlightCard } from './flight-card';
import { FlightDetails } from './flight-details';

const flight = {
  id: 'f'.repeat(24),
  airlineId: 'a'.repeat(24),
  flightNumber: 'JD777',
  status: 'SCHEDULED',
  bookable: true,
  airline: {
    id: 'a'.repeat(24),
    name: 'Joudy Demo Airways',
    code: 'JD',
    logoUrl: null,
    isActive: true,
  },
  departure: {
    airport: 'CAI',
    timeZone: 'Africa/Cairo',
    utc: '2027-03-01T12:30:00.000Z',
    local: '2027-03-01T14:30:00.000+02:00',
  },
  arrival: {
    airport: 'DXB',
    timeZone: 'Asia/Dubai',
    utc: '2027-03-01T14:45:00.000Z',
    local: '2027-03-01T18:45:00.000+04:00',
  },
  durationMinutes: 135,
  cabins: [
    {
      id: 'c'.repeat(24),
      class: 'ECONOMY',
      totalSeats: 150,
      seatsAvailable: 150,
      priceMinor: 27500,
      freeBags: 1,
      maxKgPerBag: 23,
    },
  ],
  extraBaggage: { pricePerBagMinor: 4000, maxExtraBagsPerPassenger: 2 },
  cancellationTiers: [],
} as unknown as Flight;

describe('flight details headings (GEN-15)', () => {
  it('gives every section a real level-2 heading for screen-reader navigation', () => {
    render(
      <FlightDetails
        flight={flight}
        currency="USD"
        context={{ adults: 1, children: 0, infants: 0, paired: null }}
      />,
    );
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent?.trim()),
    ).toEqual([
      'Joudy Demo Airways',
      'Cabins and fares',
      'Extra baggage',
      'Cancellation refunds',
    ]);
  });
});

describe('result card heading (GEN-15)', () => {
  it('names each result with a level-3 heading', () => {
    const result = {
      flightId: flight.id,
      cabinId: 'c'.repeat(24),
      flightNumber: 'JD777',
      airlineName: 'Joudy Demo Airways',
      airlineCode: 'JD',
      cabinClass: 'ECONOMY',
      from: 'CAI',
      to: 'DXB',
      departure: flight.departure,
      arrival: flight.arrival,
      durationMinutes: 135,
      seatsLeft: 150,
      freeBags: 1,
      maxKgPerBag: 23,
      pricePerPassengerMinor: 27500,
      totalPriceMinor: 27500,
    } as unknown as FlightResult;
    render(
      <FlightCard
        flight={result}
        currency="USD"
        passengers={1}
        actions={null}
      />,
    );
    const card = screen.getByRole('article');
    expect(within(card).getByRole('heading', { level: 3 })).toHaveTextContent(
      'Joudy Demo Airways',
    );
  });
});
