import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Page } from '@/shared/api/types';
import type {
  HotelReservation,
  RoomCalendar as Rooms,
} from '../api/dashboard.server';
import { parseWindow } from '../model/calendar';
import { ReservationsList } from './reservations-list';
import { RoomCalendar } from './room-calendar';

const page = <T,>(items: T[], over: Partial<Page<T>> = {}): Page<T> => ({
  items,
  page: 1,
  limit: 10,
  total: items.length,
  totalPages: items.length ? 1 : 0,
  ...over,
});

const night = (
  date: string,
  status: Rooms['nights'][number]['status'],
  reference: string | null = null,
) => ({ date, status, reference, holdExpiresAt: null });

describe('RoomCalendar (HTL-08)', () => {
  const window = parseWindow({ from: '2028-03-10', days: '7' }, '2028-03-01');
  const rooms = page<Rooms>([
    {
      roomId: 'r1',
      number: '101',
      type: 'Double',
      isActive: true,
      nights: [
        night('2028-03-10', 'AVAILABLE'),
        night('2028-03-11', 'BOOKED', 'HTL-7Q2K9'),
        night('2028-03-12', 'BLOCKED'),
      ],
    },
    {
      roomId: 'r2',
      number: '102',
      type: 'Family',
      isActive: false,
      nights: [
        night('2028-03-10', 'HELD'),
        night('2028-03-11', 'NOT_BOOKABLE'),
        night('2028-03-12', 'AVAILABLE'),
      ],
    },
  ]);

  it('says each night in words, with the booking reference', () => {
    render(
      <RoomCalendar
        base="/moderator/hotel/calendar"
        window={window}
        rooms={rooms}
      />,
    );
    expect(
      screen.getByText('2028-03-11: Booked, reservation HTL-7Q2K9'),
    ).toBeInTheDocument();
    expect(screen.getByText('2028-03-12: Blocked')).toBeInTheDocument();
    expect(
      screen.getByText('2028-03-10: Held for payment'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('rowheader', { name: /room 102/i }),
    ).toHaveTextContent('inactive');
  });

  it('shows the reservation reference on a booked night, not only in the tooltip (HTL-08)', () => {
    render(
      <RoomCalendar
        base="/moderator/hotel/calendar"
        window={window}
        rooms={rooms}
      />,
    );
    // The reference is printed in the cell itself; blocked and available nights print none.
    expect(screen.getByText('HTL-7Q2K9')).toBeVisible();
    expect(screen.getAllByText(/^HTL-/)).toHaveLength(1);
  });

  it('moves a whole window back and forward', () => {
    render(
      <RoomCalendar
        base="/moderator/hotel/calendar"
        window={window}
        rooms={rooms}
      />,
    );
    expect(
      screen.getByRole('link', { name: /previous 7 nights/i }),
    ).toHaveAttribute(
      'href',
      '/moderator/hotel/calendar?from=2028-03-03&days=7',
    );
    expect(
      screen.getByRole('link', { name: /next 7 nights/i }),
    ).toHaveAttribute(
      'href',
      '/moderator/hotel/calendar?from=2028-03-17&days=7',
    );
  });

  it('explains an empty hotel', () => {
    render(
      <RoomCalendar
        base="/moderator/hotel/calendar"
        window={window}
        rooms={page<Rooms>([])}
      />,
    );
    expect(screen.getByText('No rooms yet')).toBeInTheDocument();
  });
});

describe('ReservationsList (HTL-22)', () => {
  const reservation: HotelReservation = {
    id: 'b1',
    reference: 'HTL-7Q2K9',
    status: 'CONFIRMED',
    guestName: 'Mona Adel',
    adults: 2,
    children: 1,
    rooms: [{ roomId: 'r1', roomNumber: '101', adults: 2, childrenAges: [6] }],
    checkIn: '2028-03-10',
    checkOut: '2028-03-13',
    nights: 3,
    totalMinor: 36000,
    currency: 'USD',
    createdAt: '2028-02-01T10:00:00.000Z',
  };

  it('shows who, when, which rooms, the total and the status', () => {
    render(
      <ReservationsList
        base="/moderator/hotel/reservations"
        filter=""
        reservations={page([reservation])}
      />,
    );
    expect(screen.getByText('HTL-7Q2K9')).toBeInTheDocument();
    expect(
      screen.getByText(/Mona Adel · 2 adults, 1 child/),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 nights/)).toBeInTheDocument();
    expect(
      screen.getByText('Room 101 (2 adults, 1 child)'),
    ).toBeInTheDocument();
    expect(screen.getByText('$360.00')).toBeInTheDocument();
    expect(screen.getAllByText('Confirmed').length).toBeGreaterThan(0);
  });

  it('marks the active filter and explains an empty one', () => {
    render(
      <ReservationsList
        base="/moderator/hotel/reservations"
        filter="CANCELLED"
        reservations={page<HotelReservation>([])}
      />,
    );
    expect(screen.getByRole('link', { name: 'Cancelled' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('No cancelled reservations')).toBeInTheDocument();
  });
});
