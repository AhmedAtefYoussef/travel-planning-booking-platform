import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReportsView } from './reports-view';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

describe('Admin reports list states (GEN-04)', () => {
  it('shows an inline error with Try again when the reports fail to load', () => {
    render(
      <ReportsView
        query={{ filters: { status: 'OPEN' }, page: 2 }}
        result={{
          ok: false,
          status: 503,
          message: 'The service is busy.',
          fieldErrors: {},
        }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('The service is busy.');
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      expect.stringContaining('/admin/reports'),
    );
  });

  it('shows the empty state when there are no open reports', () => {
    render(
      <ReportsView
        query={{ filters: { status: 'OPEN' }, page: 1 }}
        result={{
          ok: true,
          page: { items: [], page: 1, limit: 10, total: 0, totalPages: 0 },
        }}
      />,
    );
    expect(screen.getByText('No open reports')).toBeInTheDocument();
  });
});
