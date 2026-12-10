import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const hotel = vi.hoisted(() => ({
  rooms: vi.fn(),
  reservations: vi.fn(),
  calendar: vi.fn(),
}));
const airline = vi.hoisted(() => ({
  flights: vi.fn(),
  bookings: vi.fn(),
  flight: vi.fn(),
  airline: vi.fn(),
}));

vi.mock('@/features/hotel-dashboard', () => ({
  pageParam: () => 1,
  parseReservationFilter: () => '',
  parseWindow: () => ({ from: '2026-12-01', days: 14, page: 1 }),
  RoomsTable: () => <p>rooms table</p>,
  ReservationsList: () => <p>reservations list</p>,
  RoomCalendar: () => <p>room calendar</p>,
}));
vi.mock('@/features/hotel-dashboard/server', () => ({
  assignedHotelId: vi.fn(async () => 'h1'),
  listManagedRooms: hotel.rooms,
  getHotelReservations: hotel.reservations,
  getRoomCalendar: hotel.calendar,
}));
vi.mock('@/features/airline-dashboard', () => ({
  FLIGHT_STATUSES: [],
  BOOKING_STATUSES: [],
  pageParam: () => 1,
  statusParam: () => undefined,
  BaggageForm: () => <form aria-label="baggage" />,
  TiersForm: () => <form aria-label="tiers" />,
}));
vi.mock('@/features/airline-dashboard/server', () => ({
  assignedAirlineId: vi.fn(async () => 'a1'),
  listOwnFlights: airline.flights,
  getFlightBookings: airline.bookings,
  getOwnFlight: airline.flight,
  getAirline: airline.airline,
  FlightsTable: () => <p>flights table</p>,
  FlightBookings: () => <p>bookings list</p>,
}));

import FlightBookingsPage from './airline/flights/[id]/bookings/page';
import AirlineFlightsPage from './airline/flights/page';
import PoliciesPage from './airline/policies/page';
import RoomCalendarPage from './hotel/calendar/page';
import HotelReservationsPage from './hotel/reservations/page';
import HotelRoomsPage from './hotel/rooms/page';

const never = () => new Promise<never>(() => {});
const query = { searchParams: Promise.resolve({}) } as never;

describe('Dashboard list pages: own loading state (GEN-04)', () => {
  it('Hotel rooms show a skeleton under the header while the list loads', async () => {
    hotel.rooms.mockImplementation(never);
    render(await HotelRoomsPage(query));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Rooms' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Loading rooms' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('rooms table')).toBeNull();
  });

  it('Hotel reservations show a skeleton while loading', async () => {
    hotel.reservations.mockImplementation(never);
    render(await HotelReservationsPage(query));
    expect(
      screen.getByRole('status', { name: 'Loading reservations' }),
    ).toBeInTheDocument();
  });

  it('Hotel calendar shows a skeleton while loading', async () => {
    hotel.calendar.mockImplementation(never);
    render(await RoomCalendarPage(query));
    expect(
      screen.getByRole('status', { name: 'Loading the calendar' }),
    ).toBeInTheDocument();
  });

  it('Airline flights show a skeleton under the header while loading', async () => {
    airline.flights.mockImplementation(never);
    render(await AirlineFlightsPage(query));
    expect(
      screen.getByRole('status', { name: 'Loading flights' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('flights table')).toBeNull();
  });

  it('Flight bookings show a skeleton while loading', async () => {
    airline.flight.mockImplementation(never);
    airline.bookings.mockImplementation(never);
    render(
      await FlightBookingsPage({
        params: Promise.resolve({ id: 'f1' }),
        searchParams: Promise.resolve({}),
      } as never),
    );
    expect(
      screen.getByRole('status', { name: 'Loading bookings' }),
    ).toBeInTheDocument();
  });

  it('Airline policies show the header at once and a skeleton for the forms', async () => {
    airline.airline.mockImplementation(never);
    render(await PoliciesPage());
    expect(
      screen.getByRole('heading', { level: 1, name: 'Baggage and refunds' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Loading policies' }),
    ).toBeInTheDocument();
  });
});
