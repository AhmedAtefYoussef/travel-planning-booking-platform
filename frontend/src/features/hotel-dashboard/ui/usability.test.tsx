import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { PoliciesForm } from './policies-form';
import { RoomDetailsForm } from './room-forms';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

const setHotelPolicies = vi.fn();
const updateRoom = vi.fn();
vi.mock('../api/mutations', () => ({
  setHotelPolicies: (...a: unknown[]) => setHotelPolicies(...a),
  updateRoom: (...a: unknown[]) => updateRoom(...a),
}));

const validation = (fieldErrors: Record<string, string>) =>
  new ApiError({
    status: 400,
    code: 'VALIDATION_FAILED',
    message: 'Validation failed',
    fieldErrors,
  });

beforeEach(() => vi.clearAllMocks());

describe('hotel dashboard usability (GEN-15)', () => {
  const current = {
    checkInTime: '14:00',
    checkOutTime: '12:00',
    cancellationTiers: [{ daysBefore: 2, refundPercent: 50 }],
  };

  it('GEN-15 L4: names the hotel time zone beside the check-in time', () => {
    render(
      <PoliciesForm hotelId="h1" current={current} timeZone="Africa/Cairo" />,
    );
    expect(
      screen.getByText("The hotel's local time (Africa/Cairo)."),
    ).toBeInTheDocument();
  });

  it('GEN-15 L4: falls back to plain "local time" when the zone is unknown', () => {
    render(<PoliciesForm hotelId="h1" current={current} />);
    expect(screen.getByText("The hotel's local time.")).toBeInTheDocument();
  });

  it("GEN-15 L3: puts the API's check-in error on the check-in input", async () => {
    setHotelPolicies.mockRejectedValue(
      validation({ checkInTime: 'checkInTime must be HH:mm' }),
    );
    render(<PoliciesForm hotelId="h1" current={current} />);
    fireEvent.change(screen.getByLabelText(/check-in from/i), {
      target: { value: '15:00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save policies' }));
    expect(
      await screen.findByText('checkInTime must be HH:mm'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/check-in from/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it("GEN-15 L3: maps the API's priceMinor error onto the price input", async () => {
    updateRoom.mockRejectedValue(
      validation({ priceMinor: 'priceMinor must be a whole number' }),
    );
    render(
      <RoomDetailsForm
        hotelId="h1"
        roomId="r1"
        currency="USD"
        current={{ beds: 1, maxOccupancy: 2, priceMinor: 10000 }}
      />,
    );
    fireEvent.change(screen.getByLabelText(/price per night/i), {
      target: { value: '120' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save room' }));
    expect(
      await screen.findByText('priceMinor must be a whole number'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText(/price per night/i)).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
  });
});
