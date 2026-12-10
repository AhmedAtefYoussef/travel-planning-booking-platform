import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/admin', () => ({
  AdminListSkeleton: () => <div role="status" aria-label="Loading" />,
  DirectModerationForm: () => <form aria-label="direct moderation" />,
}));
vi.mock('@/features/admin/server', () => ({
  AdminReportsSection: () => <section aria-label="reports" />,
}));

import AdminReportsPage from './page';

describe('Admin reports page: breadcrumbs (GEN-14)', () => {
  it('shows Admin > Reports like the other admin pages', async () => {
    render(
      await AdminReportsPage({
        searchParams: Promise.resolve({}),
      } as never),
    );
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(trail).getByRole('link', { name: 'Admin' })).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(within(trail).getByText('Reports')).toBeInTheDocument();
  });
});
