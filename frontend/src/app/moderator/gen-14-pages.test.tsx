import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/features/airline-dashboard', () => ({
  CreateFlightForm: () => <form aria-label="create flight" />,
}));
vi.mock('@/features/airline-dashboard/server', () => ({
  assignedAirlineId: vi.fn(async () => 'a1'),
}));
vi.mock('@/features/flights/server', () => ({
  listAllAirports: vi.fn(async () => []),
}));
vi.mock('@/features/hotel-dashboard', () => ({
  NewRoomForm: () => <form aria-label="new room" />,
}));
vi.mock('@/features/hotel-dashboard/server', () => ({
  assignedHotelId: vi.fn(async () => 'h1'),
}));

import NewFlightPage from './airline/flights/new/page';
import NewRoomPage from './hotel/rooms/new/page';

describe('Moderator form pages: back links (GEN-14)', () => {
  it('New flight links back to the flights list', async () => {
    render(await NewFlightPage());
    expect(
      screen.getByRole('link', { name: /back to flights/i }),
    ).toHaveAttribute('href', '/moderator/airline/flights');
  });

  it('Add a room links back to the rooms list', async () => {
    render(await NewRoomPage());
    expect(
      screen.getByRole('link', { name: /back to rooms/i }),
    ).toHaveAttribute('href', '/moderator/hotel/rooms');
  });
});
