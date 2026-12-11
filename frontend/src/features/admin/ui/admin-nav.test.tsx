import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminNav } from './admin-nav';

let pathname = '/admin';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

describe('AdminNav (GEN-15 N4)', () => {
  it('marks the overview only on /admin', () => {
    pathname = '/admin';
    render(<AdminNav />);
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Accounts' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('marks the current section on a sub-page and not the overview', () => {
    pathname = '/admin/audit-logs';
    render(<AdminNav />);
    expect(screen.getByRole('link', { name: 'Audit log' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(
      screen.getByRole('navigation', { name: 'Admin sections' }),
    ).toBeInTheDocument();
  });
});
