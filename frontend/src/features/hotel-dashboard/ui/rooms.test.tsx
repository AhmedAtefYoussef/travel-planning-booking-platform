import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { NewRoomForm } from './room-forms';

const push = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const createRoom = vi.fn();
vi.mock('../api/mutations', () => ({
  createRoom: (...a: unknown[]) => createRoom(...a),
  updateRoom: vi.fn(),
}));

const conflict = (message: string, fieldErrors = {}) =>
  new ApiError({ status: 409, code: 'CONFLICT', message, fieldErrors });

beforeEach(() => vi.clearAllMocks());

describe('NewRoomForm (HTL-03)', () => {
  const fill = (label: RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('checks the fields before sending', async () => {
    render(<NewRoomForm hotelId="h1" currency="USD" roomsHref="/rooms" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add room' }));
    expect(
      await screen.findByText('Enter the room number or name.'),
    ).toBeInTheDocument();
    expect(createRoom).not.toHaveBeenCalled();
  });

  it('creates the room with the price in minor units, then opens it', async () => {
    createRoom.mockResolvedValue({ id: 'r9' });
    render(<NewRoomForm hotelId="h1" currency="USD" roomsHref="/rooms" />);
    fill(/room number or name/i, '301');
    fill(/^type/i, 'Double');
    fill(/price per night/i, '95.50');
    fireEvent.click(screen.getByRole('button', { name: 'Add room' }));
    await waitFor(() =>
      expect(createRoom).toHaveBeenCalledWith('h1', {
        number: '301',
        type: 'Double',
        beds: 1,
        maxOccupancy: 2,
        priceMinor: 9550,
      }),
    );
    expect(push).toHaveBeenCalledWith('/rooms/r9');
  });

  it('puts a duplicate number on the number field only', async () => {
    createRoom.mockRejectedValue(
      conflict('A record with this hotelId, number already exists', {
        hotelId: 'hotelId already exists',
        number: 'number already exists',
      }),
    );
    render(<NewRoomForm hotelId="h1" currency="USD" roomsHref="/rooms" />);
    fill(/room number or name/i, '101');
    fill(/^type/i, 'Double');
    fill(/price per night/i, '95');
    fireEvent.click(screen.getByRole('button', { name: 'Add room' }));
    expect(
      await screen.findByText('number already exists'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/A record with this/)).not.toBeInTheDocument();
  });
});
