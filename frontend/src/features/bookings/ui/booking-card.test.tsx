import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { emptyCopy } from '../model/labels';
import type { FlightBookingRow, HotelBookingRow } from '../model/types';
import { FlightBookingCard, HotelBookingCard } from './booking-card';
import { BookingListView } from './booking-list-view';

const flight: FlightBookingRow = {
  id: 'f1',
  reference: 'FL-7K3M9QX2',
  status: 'CONFIRMED',
  group: 'UPCOMING',
  tripType: 'ONE_WAY',
  cabinClass: 'ECONOMY',
  segments: [
    {
      flightNumber: 'MS901',
      from: 'CAI',
      to: 'DXB',
      cabinClass: 'ECONOMY',
      departureUtc: '2027-12-01T12:30:00.000Z',
      arrivalUtc: '2027-12-01T14:45:00.000Z',
      departureLocal: '2027-12-01T14:30:00.000+02:00',
      arrivalLocal: '2027-12-01T18:45:00.000+04:00',
      departureTimeZone: 'Africa/Cairo',
      arrivalTimeZone: 'Asia/Dubai',
    },
  ],
  passengers: [{ type: 'ADULT', firstName: 'Mona', lastName: 'Adel' }],
  passengerCount: 2,
  totalMinor: 240000,
  currency: 'EGP',
  holdExpiresAt: null,
  createdAt: '2027-11-01T10:00:00.000Z',
};

const hotel: HotelBookingRow = {
  id: 'h1',
  reference: null,
  status: 'PENDING_PAYMENT',
  group: 'UPCOMING',
  hotelId: 'hotel-1',
  hotelName: 'Nile View Hotel',
  checkIn: '2027-12-10',
  checkOut: '2027-12-13',
  nights: 3,
  rooms: [{ roomId: 'r1', roomNumber: '101', adults: 3, childrenAges: [6] }],
  guests: { adults: 3, children: 1 },
  totalMinor: 45000,
  currency: 'EGP',
  holdExpiresAt: '2027-11-01T10:10:00.000Z',
  createdAt: '2027-11-01T10:00:00.000Z',
};

describe('FlightBookingCard', () => {
  it('shows reference, status, airport local times and total', () => {
    render(<FlightBookingCard booking={flight} />);
    expect(screen.getByText('FL-7K3M9QX2')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText('MS901')).toBeInTheDocument();
    // 12:30 UTC is 14:30 in Cairo; 14:45 UTC is 18:45 in Dubai.
    expect(screen.getByText(/Departs .*14:30/)).toBeInTheDocument();
    expect(screen.getByText(/arrives .*18:45/)).toBeInTheDocument();
    expect(screen.getByText(/2 passengers/)).toBeInTheDocument();
    expect(screen.getByText(/2,400\.00/)).toBeInTheDocument();
  });

  it('links to the detail page', () => {
    render(<FlightBookingCard booking={flight} />);
    expect(screen.getByRole('link', { name: 'View details' })).toHaveAttribute(
      'href',
      '/bookings/flights/f1',
    );
  });
});

describe('HotelBookingCard', () => {
  it('shows a pending hold as awaiting payment with a pay link', () => {
    render(<HotelBookingCard booking={hotel} />);
    expect(screen.getByText('Awaiting payment')).toBeInTheDocument();
    expect(screen.getByText('Pending payment')).toBeInTheDocument();
    expect(screen.getByText(/Pay before/)).toBeInTheDocument();
    expect(screen.getByText('Nile View Hotel')).toBeInTheDocument();
    expect(screen.getByText(/3 nights/)).toBeInTheDocument();
    expect(screen.getByText(/1 room · 3 adults, 1 child/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay now' })).toHaveAttribute(
      'href',
      '/checkout/hotel/h1',
    );
  });
});

describe('BookingListView (GEN-04 empty states, GEN-16 error states)', () => {
  it('shows the empty state of the group with a search action', () => {
    render(
      <BookingListView
        params={{ kind: 'hotels', group: 'PAST', page: 1 }}
        result={{
          ok: true,
          kind: 'hotels',
          data: { items: [], page: 1, total: 0, totalPages: 0 },
        }}
      />,
    );
    const copy = emptyCopy('hotels', 'PAST');
    expect(
      screen.getByRole('heading', { name: copy.title }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search hotels' })).toHaveAttribute(
      'href',
      '/hotels',
    );
  });

  it('shows an error state by status', () => {
    render(
      <BookingListView
        params={{ kind: 'flights', group: 'UPCOMING', page: 1 }}
        result={{ ok: false, status: 503 }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      /servers had a problem/,
    );
  });

  it('keeps kind and group in the pagination links', () => {
    render(
      <BookingListView
        params={{ kind: 'flights', group: 'PAST', page: 1 }}
        result={{
          ok: true,
          kind: 'flights',
          data: { items: [flight], page: 1, total: 12, totalPages: 2 },
        }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Page 2' })).toHaveAttribute(
      'href',
      '/bookings?kind=flights&group=PAST&page=2',
    );
  });
});
