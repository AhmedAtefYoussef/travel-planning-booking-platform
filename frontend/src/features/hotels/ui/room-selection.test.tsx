import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PickedRoom } from '../model/selection';
import { RoomSelection, RoomToggle, SelectionBar } from './room-selection';

const HOTEL = '6b086d10fcb9f2fbf4d641dd';
const stay = { checkIn: '2028-03-10', checkOut: '2028-03-13', guests: 3 };
const room = (n: number, maxOccupancy = 2): PickedRoom => ({
  id: `6b086d10fcb9f2fbf4d641${String(n).padStart(2, '0')}`,
  number: String(100 + n),
  type: 'Double',
  maxOccupancy,
  stayTotalMinor: 36000,
});

function Picker({ rooms }: { rooms: PickedRoom[] }) {
  return (
    <RoomSelection>
      {rooms.map((r) => (
        <RoomToggle key={r.id} room={r} />
      ))}
      <SelectionBar hotelId={HOTEL} stay={stay} currency="USD" />
    </RoomSelection>
  );
}

const pick = (number: string) =>
  fireEvent.click(
    screen.getByRole('checkbox', { name: `Choose room ${number}` }),
  );

describe('room picker (HTL-15)', () => {
  it('asks for a room until one is picked', () => {
    render(<Picker rooms={[room(1)]} />);
    expect(screen.getByText(/Choose one or more rooms/)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Continue to checkout' }),
    ).not.toBeInTheDocument();
  });

  it('totals the picked rooms and links to checkout with the guest split', () => {
    render(<Picker rooms={[room(1), room(2)]} />);
    pick('101');
    pick('102');
    expect(
      screen.getByText('2 rooms chosen · $720.00 for the stay'),
    ).toBeInTheDocument();
    const href = screen
      .getByRole('link', { name: 'Continue to checkout' })
      .getAttribute('href');
    expect(href).toBe(
      `/checkout/hotel?hotelId=${HOTEL}&checkIn=2028-03-10&checkOut=2028-03-13` +
        `&rooms=${room(1).id}%3A2&rooms=${room(2).id}%3A1`,
    );
  });

  it('unpicks a room and clears the choice', () => {
    render(<Picker rooms={[room(1), room(2)]} />);
    pick('101');
    pick('101');
    expect(screen.getByText(/Choose one or more rooms/)).toBeInTheDocument();
    pick('102');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText(/Choose one or more rooms/)).toBeInTheDocument();
  });

  it('blocks checkout until the picked rooms sleep every searched guest', () => {
    render(<Picker rooms={[room(1, 2), room(2, 2)]} />);
    pick('101');
    expect(screen.getByText(/you searched for 3/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Continue to checkout' }),
    ).toBeDisabled();
    expect(
      screen.queryByRole('link', { name: 'Continue to checkout' }),
    ).not.toBeInTheDocument();
    pick('102');
    expect(screen.queryByText(/you searched for 3/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Continue to checkout' }),
    ).toHaveAttribute('href', expect.stringContaining('/checkout/hotel?'));
  });

  it('allows at most 10 rooms', () => {
    const rooms = Array.from({ length: 11 }, (_, i) => room(i + 1));
    render(<Picker rooms={rooms} />);
    for (let n = 1; n <= 10; n++) pick(String(100 + n));
    expect(
      screen.getByRole('checkbox', { name: 'Choose room 111' }),
    ).toBeDisabled();
    expect(screen.getByText(/10 rooms chosen/)).toBeInTheDocument();
  });
});
