import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AccountStatusBadge,
  ActiveBadge,
  StatusBadge,
  accountStatusLabel,
  bookingStatusLabel,
  type AccountStatus,
  type BookingStatus,
} from '@/shared/ui/status-badge';

const cases: [BookingStatus, string][] = [
  ['PENDING_PAYMENT', 'Pending payment'],
  ['CONFIRMED', 'Confirmed'],
  ['COMPLETED', 'Completed'],
  ['EXPIRED', 'Expired'],
  ['CANCELLED', 'Cancelled'],
];

describe('StatusBadge', () => {
  it.each(cases)('renders %s as "%s"', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(bookingStatusLabel(status)).toBe(label);
  });
});

const accountCases: [AccountStatus, string][] = [
  ['ACTIVE', 'Active'],
  ['SUSPENDED', 'Suspended'],
  ['DEACTIVATED', 'Deactivated'],
];

describe('AccountStatusBadge', () => {
  it.each(accountCases)('renders %s as "%s"', (status, label) => {
    render(<AccountStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(accountStatusLabel(status)).toBe(label);
  });
});

describe('ActiveBadge', () => {
  it('labels active and inactive providers', () => {
    render(
      <>
        <ActiveBadge active />
        <ActiveBadge active={false} />
      </>,
    );
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Inactive')).toBeInTheDocument();
  });
});
