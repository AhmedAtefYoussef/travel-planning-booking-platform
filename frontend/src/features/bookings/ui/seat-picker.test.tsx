import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlightBookingDetails, SeatMap } from '../model/types';
import { SeatPicker } from './seat-picker';

const state: { map: SeatMap; fail?: boolean } = {
  map: {
    segmentIndex: 0,
    cabinClass: 'ECONOMY',
    totalSeats: 6,
    available: ['1A', '1B', '1C', '1D', '1E', '1F'],
    taken: ['1B'],
    mine: [],
  },
};
const picked: unknown[] = [];
vi.mock('../api/bookings-api', () => ({
  getSeatMap: () => Promise.resolve(state.map),
  selectSeat: (_id: string, body: { passengerIndex: number; seat: string }) => {
    picked.push(body);
    if (state.fail) {
      return Promise.reject(new Error('That seat was just taken.'));
    }
    return Promise.resolve({
      ...state.map,
      mine: [{ passengerIndex: body.passengerIndex, seat: body.seat }],
    });
  },
}));

const booking = {
  id: '6730c5f1e4b0a1b2c3d4e5aa',
  status: 'CONFIRMED',
  segments: [{ flightId: 'f1' }],
  passengers: [
    { type: 'ADULT', firstName: 'Mona', lastName: 'Ali' },
    { type: 'INFANT', firstName: 'Baby', lastName: 'Ali' },
  ],
} as unknown as FlightBookingDetails;

/** FLT-28 seat picker UI. */
describe('SeatPicker (FLT-28)', () => {
  beforeEach(() => {
    picked.length = 0;
    state.fail = false;
  });

  it('offers only travellers who get a seat and sends the chosen seat', async () => {
    render(<SeatPicker booking={booking} />);
    expect(await screen.findByRole('group', { name: 'Seat map' })).toBeTruthy();
    expect(screen.queryByText(/Baby/)).toBeNull();
    await userEvent.click(
      screen.getByRole('button', { name: 'Seat 1C, free' }),
    );
    await waitFor(() =>
      expect(picked).toEqual([
        { segmentIndex: 0, passengerIndex: 0, seat: '1C' },
      ]),
    );
    expect(
      await screen.findByRole('button', { name: 'Seat 1C, selected' }),
    ).toBeTruthy();
  });

  it('disables a taken seat', async () => {
    render(<SeatPicker booking={booking} />);
    const taken = await screen.findByRole('button', { name: 'Seat 1B, taken' });
    expect(taken).toHaveProperty('disabled', true);
  });

  it('shows the error when the seat just went', async () => {
    state.fail = true;
    render(<SeatPicker booking={booking} />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Seat 1A, free' }),
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
