import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { BaggageForm } from './policy-forms';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

const setBaggagePolicy = vi.fn();
vi.mock('../api/mutations', () => ({
  setBaggagePolicy: (...a: unknown[]) => setBaggagePolicy(...a),
  setCancellationPolicy: vi.fn(),
}));

describe('airline dashboard usability (GEN-15)', () => {
  beforeEach(() => vi.clearAllMocks());

  it("GEN-15 L3: maps the API's baggage field names onto the form inputs", async () => {
    setBaggagePolicy.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: {
          pricePerBagMinor: 'pricePerBagMinor must be a whole number',
          maxExtraBagsPerPassenger: 'maxExtraBagsPerPassenger is too high',
        },
      }),
    );
    render(<BaggageForm airlineId="a1" currency="USD" current={null} />);
    fireEvent.change(screen.getByLabelText(/price per extra bag/i), {
      target: { value: '25' },
    });
    fireEvent.change(screen.getByLabelText(/extra bags per passenger/i), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save baggage/i }));
    expect(
      await screen.findByText('pricePerBagMinor must be a whole number'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('maxExtraBagsPerPassenger is too high'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/price per extra bag/i)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});
