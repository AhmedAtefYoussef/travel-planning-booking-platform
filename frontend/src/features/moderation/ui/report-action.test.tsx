import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReportAction } from './report-action';

const auth = vi.hoisted(() => ({ state: { status: 'loading' } as unknown }));
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({ state: auth.state }),
}));
vi.mock('next/navigation', () => ({ usePathname: () => '/itineraries/i1' }));
vi.mock('../api/report-api', () => ({ reportContent: vi.fn() }));

function show(authorId = 'owner') {
  render(
    <ReportAction
      targetType="ITINERARY"
      targetId="i1"
      authorId={authorId}
      itemName='itinerary "Nile"'
    />,
  );
}
const user = (id: string, role: string) => ({
  status: 'authenticated',
  user: { id, role },
});

describe('ReportAction (GEN-09, ACC-10, ACC-11)', () => {
  it('shows nothing until the session is known', () => {
    auth.state = { status: 'loading' };
    show();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sends guests to log in and back to the page', () => {
    auth.state = { status: 'guest' };
    show();
    expect(
      screen.getByRole('link', { name: 'Log in to report itinerary "Nile"' }),
    ).toHaveAttribute('href', '/login?next=%2Fitineraries%2Fi1');
  });

  it('offers Report to a signed-in user who is not the author', () => {
    auth.state = user('someone', 'USER');
    show();
    expect(
      screen.getByRole('button', { name: 'Report itinerary "Nile"' }),
    ).toBeInTheDocument();
  });

  it('hides Report from the author and from other roles', () => {
    auth.state = user('owner', 'USER');
    show('owner');
    expect(screen.queryByRole('button')).toBeNull();
    auth.state = user('admin', 'ADMIN');
    show();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
