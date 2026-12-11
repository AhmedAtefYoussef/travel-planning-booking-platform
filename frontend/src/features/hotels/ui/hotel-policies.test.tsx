import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HotelPolicies } from './hotel-policies';

const hotel = {
  checkInTime: '14:00',
  checkOutTime: '12:00',
  cancellationTiers: [{ daysBefore: 2, refundPercent: 50 }],
} as never;

describe('HotelPolicies time zone (GEN-15 L4)', () => {
  it('names the hotel zone', () => {
    render(<HotelPolicies hotel={hotel} timeZone="Africa/Cairo" />);
    expect(
      screen.getByText(/local time \(Africa\/Cairo\)\./),
    ).toBeInTheDocument();
  });
  it('falls back to plain local time', () => {
    render(<HotelPolicies hotel={hotel} />);
    expect(screen.getByText(/local time\. Refunds/)).toBeInTheDocument();
  });
});
