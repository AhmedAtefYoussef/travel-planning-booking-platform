import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { LinkableBooking } from '../model/links';
import { LinkBookingForm } from './link-booking-form';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const api = vi.hoisted(() => ({ linkBooking: vi.fn() }));
vi.mock('../api/links-api', () => api);

const days = [
  { id: 'd1', label: 'Day 1 · Cairo' },
  { id: 'd2', label: 'Day 2 · Paris' },
];
const bookings: LinkableBooking[] = [
  { type: 'FLIGHT', id: 'f1', label: 'Flight FLT-ABC123 · CAI → CDG' },
  { type: 'HOTEL', id: 'h1', label: 'Seine View · 3 nights' },
];

function renderForm(list: LinkableBooking[] | null = bookings) {
  render(<LinkBookingForm itineraryId="i1" bookings={list} days={days} />);
}

describe('LinkBookingForm (ITN-27)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('links the picked booking to the picked day, then refreshes the page', async () => {
    api.linkBooking.mockResolvedValue({});
    renderForm();
    expect(screen.getByRole('group', { name: 'Flights' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Booking/), {
      target: { value: 'HOTEL:h1' },
    });
    fireEvent.change(screen.getByLabelText(/Day/), {
      target: { value: 'd2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Link booking' }));
    await waitFor(() =>
      expect(api.linkBooking).toHaveBeenCalledWith('i1', {
        type: 'HOTEL',
        bookingId: 'h1',
        dayId: 'd2',
      }),
    );
    expect(toast.success).toHaveBeenCalledWith(
      'Hotel stay added to the budget.',
    );
    expect(refresh).toHaveBeenCalled();
  });

  it('shows the API’s message when the booking is already linked', async () => {
    api.linkBooking.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'BOOKING_ALREADY_LINKED',
        message: 'This booking is already linked to this itinerary',
      }),
    );
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Link booking' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This booking is already linked to this itinerary',
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it('explains when there is nothing to link, or the bookings could not be read', () => {
    renderForm([]);
    expect(
      screen.getByText(/no confirmed flights or hotels to link yet/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(
      screen.queryByRole('button', { name: 'Link booking' }),
    ).not.toBeInTheDocument();
  });

  it('says so when the bookings could not be loaded', () => {
    renderForm(null);
    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
  });
});
