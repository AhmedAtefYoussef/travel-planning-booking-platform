import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

let state: Record<string, unknown> = { status: 'guest' };
vi.mock('@/features/auth/ui/auth-provider', () => ({
  useAuth: () => ({ state }),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('sonner', () => ({ toast }));

const api = vi.hoisted(() => ({
  fetchFavouriteIds: vi.fn(),
  addFavourite: vi.fn(),
  removeFavourite: vi.fn(),
}));
vi.mock('../api/favourites-api', () => api);

import { FavouriteButton, resetFavouriteCache } from './favourite-button';

const user = (role = 'USER') => ({
  status: 'authenticated',
  user: { id: 'u1', role },
});
const button = () => screen.getByRole('button', { name: /to favourites/ });

describe('FavouriteButton (BON-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetFavouriteCache();
    state = user();
    api.fetchFavouriteIds.mockResolvedValue([]);
  });

  it('starts pressed when the hotel is already saved, and is disabled until known', async () => {
    api.fetchFavouriteIds.mockResolvedValue(['h1']);
    render(<FavouriteButton type="HOTEL" targetId="h1" name="Nile" />);
    expect(button()).toBeDisabled();
    await waitFor(() => expect(button()).not.toBeDisabled());
    expect(button()).toHaveAttribute('aria-pressed', 'true');
    expect(api.fetchFavouriteIds).toHaveBeenCalledWith('HOTEL');
  });

  it('saves, then removes, keeping the state from the server', async () => {
    api.addFavourite.mockResolvedValue({});
    api.removeFavourite.mockResolvedValue({});
    const onChange = vi.fn();
    render(
      <FavouriteButton
        type="ITINERARY"
        targetId="i1"
        name="Trip"
        onChange={onChange}
      />,
    );
    await waitFor(() => expect(button()).not.toBeDisabled());
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(api.addFavourite).toHaveBeenCalledWith('ITINERARY', 'i1');
    expect(onChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'false'),
    );
    expect(api.removeFavourite).toHaveBeenCalledWith('ITINERARY', 'i1');
  });

  it('loads the saved ids once for several hearts on a page', async () => {
    render(
      <>
        <FavouriteButton type="HOTEL" targetId="a" name="A" />
        <FavouriteButton type="HOTEL" targetId="b" name="B" />
      </>,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Save A/ })).not.toBeDisabled(),
    );
    expect(api.fetchFavouriteIds).toHaveBeenCalledTimes(1);
  });

  it('sends a guest to sign in without calling the API', () => {
    state = { status: 'guest' };
    window.history.replaceState(null, '', '/hotels/h1');
    render(<FavouriteButton type="HOTEL" targetId="h1" name="Nile" />);
    fireEvent.click(button());
    expect(push).toHaveBeenCalledWith('/login?next=%2Fhotels%2Fh1');
    expect(api.addFavourite).not.toHaveBeenCalled();
    expect(api.fetchFavouriteIds).not.toHaveBeenCalled();
  });

  it('shows nothing to roles that cannot save', () => {
    state = user('ADMIN');
    render(<FavouriteButton type="HOTEL" targetId="h1" name="Nile" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps its state and explains a failure', async () => {
    api.addFavourite.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Hotel not found',
      }),
    );
    render(<FavouriteButton type="HOTEL" targetId="h1" name="Nile" />);
    await waitFor(() => expect(button()).not.toBeDisabled());
    fireEvent.click(button());
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    expect(button()).not.toBeDisabled();
  });

  it('still works as a toggle when the saved ids cannot be read', async () => {
    api.fetchFavouriteIds.mockRejectedValue(new Error('offline'));
    api.addFavourite.mockResolvedValue({});
    render(<FavouriteButton type="HOTEL" targetId="h1" name="Nile" />);
    await waitFor(() => expect(button()).not.toBeDisabled());
    fireEvent.click(button());
    await waitFor(() =>
      expect(button()).toHaveAttribute('aria-pressed', 'true'),
    );
  });
});
