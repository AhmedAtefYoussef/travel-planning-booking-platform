import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

let status: 'loading' | 'guest' | 'authenticated' = 'authenticated';
let role = 'USER';
const requireSignIn = vi.fn(() => status === 'authenticated');
const signInIfUnauthenticated = vi.fn(
  (e: unknown) => e instanceof ApiError && e.status === 401,
);
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({
    state: {
      status,
      user: status === 'authenticated' ? { id: 'u1', role } : null,
    },
  }),
  useRequireSignIn: () => ({ requireSignIn, signInIfUnauthenticated }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const apiMocks = vi.hoisted(() => ({
  fetchSavedIds: vi.fn(),
  saveFavourite: vi.fn(),
  removeFavourite: vi.fn(),
}));
vi.mock('../api/favourites-api', () => apiMocks);

import { FavouriteButton } from './favourite-button';
import { RemoveFavourite } from './remove-favourite';

const HOTEL = '6af0eaaec77901aa9f228660';

beforeEach(() => {
  status = 'authenticated';
  role = 'USER';
  refresh.mockReset();
  requireSignIn.mockClear();
  signInIfUnauthenticated.mockClear();
  toast.success.mockReset();
  toast.error.mockReset();
  Object.values(apiMocks).forEach((m) => m.mockReset());
});

describe('FavouriteButton (BON-02)', () => {
  it('shows a saved item as pressed and removes it on click', async () => {
    apiMocks.fetchSavedIds.mockResolvedValue([HOTEL]);
    apiMocks.removeFavourite.mockResolvedValue(undefined);
    render(<FavouriteButton type="HOTEL" id={HOTEL} name="Nile View" />);

    const button = await screen.findByRole('button', {
      name: 'Remove Nile View from favourites',
    });
    expect(apiMocks.fetchSavedIds).toHaveBeenCalledWith('HOTEL', [HOTEL]);
    expect(button).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(button);
    expect(apiMocks.removeFavourite).toHaveBeenCalledWith('HOTEL', HOTEL);
    expect(
      await screen.findByRole('button', {
        name: 'Save Nile View to favourites',
      }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(toast.success).toHaveBeenCalledWith('Removed from your favourites.');
  });

  it('saves an item and turns the heart on at once', async () => {
    apiMocks.fetchSavedIds.mockResolvedValue([]);
    let resolve: () => void = () => {};
    apiMocks.saveFavourite.mockReturnValue(
      new Promise<void>((r) => {
        resolve = r;
      }),
    );
    render(<FavouriteButton type="ITINERARY" id={HOTEL} name="Egypt" />);

    await userEvent.click(
      await screen.findByRole('button', { name: 'Save Egypt to favourites' }),
    );
    // Optimistic: pressed before the API answers.
    expect(
      screen.getByRole('button', { name: 'Remove Egypt from favourites' }),
    ).toHaveAttribute('aria-pressed', 'true');
    resolve();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Saved to your favourites.'),
    );
    expect(apiMocks.saveFavourite).toHaveBeenCalledWith('ITINERARY', HOTEL);
  });

  it('puts the heart back and explains when the API refuses', async () => {
    apiMocks.fetchSavedIds.mockResolvedValue([]);
    apiMocks.saveFavourite.mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Hotel not found',
      }),
    );
    render(<FavouriteButton type="HOTEL" id={HOTEL} name="Nile View" />);

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Save Nile View to favourites',
      }),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Save Nile View to favourites',
      }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(toast.error).toHaveBeenCalledWith(
      'This hotel is no longer available to save.',
    );
  });

  it('sends a guest to log in instead of calling the API (ACC-10)', async () => {
    status = 'guest';
    render(<FavouriteButton type="HOTEL" id={HOTEL} name="Nile View" />);

    await userEvent.click(
      screen.getByRole('button', { name: 'Save Nile View to favourites' }),
    );
    expect(requireSignIn).toHaveBeenCalled();
    expect(apiMocks.fetchSavedIds).not.toHaveBeenCalled();
    expect(apiMocks.saveFavourite).not.toHaveBeenCalled();
  });

  it('sends the user to log in when the session ended (401)', async () => {
    apiMocks.fetchSavedIds.mockResolvedValue([]);
    apiMocks.saveFavourite.mockRejectedValue(
      new ApiError({ status: 401, code: 'UNAUTHENTICATED', message: 'x' }),
    );
    render(<FavouriteButton type="HOTEL" id={HOTEL} name="Nile View" />);
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Save Nile View to favourites',
      }),
    );
    await waitFor(() => expect(signInIfUnauthenticated).toHaveBeenCalled());
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('is not offered to admins and moderators', () => {
    role = 'ADMIN';
    const { container } = render(
      <FavouriteButton type="HOTEL" id={HOTEL} name="Nile View" />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(apiMocks.fetchSavedIds).not.toHaveBeenCalled();
  });
});

describe('RemoveFavourite (BON-02)', () => {
  it('removes the item and refreshes the list', async () => {
    apiMocks.removeFavourite.mockResolvedValue(undefined);
    render(<RemoveFavourite type="HOTEL" id={HOTEL} name="Nile View" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Nile View from favourites' }),
    );
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove',
      }),
    );
    expect(apiMocks.removeFavourite).toHaveBeenCalledWith('HOTEL', HOTEL);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('keeps the item and shows the error when removing fails', async () => {
    apiMocks.removeFavourite.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Offline' }),
    );
    render(<RemoveFavourite type="HOTEL" id={HOTEL} name="Nile View" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Nile View from favourites' }),
    );
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Remove',
      }),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(refresh).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Remove Nile View from favourites' }),
    ).toBeEnabled();
  });

  it('asks first and removes nothing when the user cancels (GEN-03)', async () => {
    render(<RemoveFavourite type="HOTEL" id={HOTEL} name="Nile View" />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Nile View from favourites' }),
    );
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(apiMocks.removeFavourite).not.toHaveBeenCalled();
  });
});
