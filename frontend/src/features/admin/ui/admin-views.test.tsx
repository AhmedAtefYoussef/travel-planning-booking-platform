import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { parseAccountsQuery } from '../model/accounts-filters';
import { parseAuditQuery } from '../model/audit-filters';
import { parseBookingsQuery } from '../model/bookings-filters';
import type {
  AdminAccount,
  AdminBooking,
  AuditLog,
  ListResult,
} from '../model/types';
import { AccountsView } from './accounts-view';
import { AuditView } from './audit-view';
import { BookingsView } from './bookings-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const booking: AdminBooking = {
  id: '6730c5f1e4b0a1b2c3d4e5f6',
  type: 'HOTEL',
  reference: null,
  status: 'PENDING_PAYMENT',
  user: { id: 'u1', name: 'Mona Adel', email: 'mona@example.com' },
  provider: { type: 'HOTEL', id: 'h1', name: 'Nile Palace' },
  summary: 'Room 101',
  startsAt: '2028-06-01T00:00:00.000Z',
  endsAt: '2028-06-04T00:00:00.000Z',
  checkIn: '2028-06-01',
  checkOut: '2028-06-04',
  totalMinor: 115000,
  currency: 'EGP',
  createdAt: '2028-05-01T10:15:30.000Z',
};

const entry: AuditLog = {
  id: 'l1',
  action: 'SUSPEND_ACCOUNT',
  actor: { id: '6730c5f1e4b0a1b2c3d4e5f6', role: 'ADMIN' },
  targetType: 'USER',
  targetId: '6730c5f1e4b0a1b2c3d4e5aa',
  reason: 'Repeated spam reports',
  metadata: { previousStatus: 'ACTIVE' },
  createdAt: '2026-11-16T10:15:30.000Z',
};

function page<T>(items: T[]): ListResult<T> {
  return {
    ok: true,
    page: { items, page: 1, limit: 10, total: items.length, totalPages: 1 },
  };
}

describe('BookingsView', () => {
  it('renders a booking row with a dash for a hold without a reference', () => {
    render(
      <BookingsView query={parseBookingsQuery({})} result={page([booking])} />,
    );
    const table = screen.getByRole('table');
    const row = within(table).getByText('Mona Adel').closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('—')).toBeInTheDocument();
    expect(cells.getByText('mona@example.com')).toBeInTheDocument();
    expect(cells.getByText('Nile Palace')).toBeInTheDocument();
    expect(cells.getByText('Pending payment')).toBeInTheDocument();
    expect(cells.getByText(/^Thu.*2028 – Sun.*2028$/)).toBeInTheDocument();
    expect(cells.getByText(/1,150\.00/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /FL-/ })).toBeNull();
  });

  it('shows the empty state', () => {
    render(<BookingsView query={parseBookingsQuery({})} result={page([])} />);
    expect(
      screen.getByRole('heading', { name: 'No bookings found' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows API field errors next to the matching filter', () => {
    render(
      <BookingsView
        query={parseBookingsQuery({})}
        result={{
          ok: false,
          status: 400,
          message: 'Validation failed',
          fieldErrors: { status: 'status is not valid' },
        }}
      />,
    );
    expect(screen.getByLabelText('Status')).toHaveAccessibleDescription(
      'status is not valid',
    );
  });

  it('shows the range message and an error state for other failures', () => {
    render(
      <BookingsView
        query={parseBookingsQuery({ from: '2028-06-30', to: '2028-06-01' })}
        result={{ ok: false, status: 500, message: 'Boom', fieldErrors: {} }}
      />,
    );
    expect(screen.getByLabelText('Trips until')).toHaveAccessibleDescription(
      'The end date must be on or after the start date.',
    );
    expect(screen.getByText('Boom')).toBeInTheDocument();
  });
});

describe('AuditView', () => {
  it('renders an entry with label, actor, target, reason and metadata', () => {
    render(<AuditView query={parseAuditQuery({})} result={page([entry])} />);
    const row = within(screen.getByRole('table'))
      .getByText('Account suspended')
      .closest('tr') as HTMLElement;
    expect(within(row).getByText(/Admin/)).toBeInTheDocument();
    expect(within(row).getByText('…d4e5f6')).toBeInTheDocument();
    expect(
      within(row).getByText('6730c5f1e4b0a1b2c3d4e5aa'),
    ).toBeInTheDocument();
    expect(within(row).getByText('Repeated spam reports')).toBeInTheDocument();
    expect(within(row).getByText('previous status:')).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    render(<AuditView query={parseAuditQuery({})} result={page([])} />);
    expect(
      screen.getByRole('heading', { name: 'No audit entries found' }),
    ).toBeInTheDocument();
  });
});

describe('AccountsView', () => {
  const moderator: AdminAccount = {
    id: 'm1',
    name: 'Demo Airline Moderator',
    email: 'demo.airline@example.com',
    role: 'AIRLINE_MODERATOR',
    status: 'ACTIVE',
    registeredAt: '2026-11-11T10:00:00.000Z',
    assignedProvider: {
      type: 'AIRLINE',
      providerId: '6b1950e9366e91caaef3b09e',
    },
  };

  it('shows the provider name instead of the id, and the id when the name is unknown (GEN-15)', () => {
    const query = parseAccountsQuery({});
    const { rerender } = render(
      <AccountsView
        query={query}
        result={page([moderator])}
        providerNames={{ 'AIRLINE:6b1950e9366e91caaef3b09e': 'Demo Air' }}
      />,
    );
    const row = within(screen.getByRole('table'))
      .getByText('Demo Airline Moderator')
      .closest('tr') as HTMLElement;
    expect(within(row).getByText('Airline · Demo Air')).toBeInTheDocument();
    expect(within(row).queryByText(/6b1950e9/)).toBeNull();

    rerender(<AccountsView query={query} result={page([moderator])} />);
    expect(
      screen.getAllByText('Airline · 6b1950e9366e91caaef3b09e').length,
    ).toBeGreaterThan(0);
  });
});
