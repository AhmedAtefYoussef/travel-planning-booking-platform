import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { UserProfile } from '@/shared/api/types';

const replace = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const reload = vi.fn().mockResolvedValue(undefined);
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({
    state: { status: 'guest', user: null },
    reload,
    logout: vi.fn(),
  }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const apiMocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  changePassword: vi.fn(),
  updateProfile: vi.fn(),
  deactivateAccount: vi.fn(),
}));
vi.mock('../api/account-api', () => apiMocks);

import { DeactivateAccount } from './deactivate-account';
import { ProfileForm } from './profile-form';

const profile: UserProfile = {
  id: '6730c5f1e4b0a1b2c3d4e5f6',
  name: 'Mona',
  email: 'mona@example.com',
  role: 'USER',
  status: 'ACTIVE',
  mustChangePassword: false,
  emailVerified: true,
  createdAt: '2026-11-11T10:00:00.000Z',
};
const currencies = [
  { code: 'EGP', name: 'Egyptian Pound', minorUnits: 2 },
  { code: 'USD', name: 'US Dollar', minorUnits: 2 },
];

beforeEach(() => {
  replace.mockReset();
  refresh.mockReset();
  reload.mockClear();
  toast.success.mockReset();
  Object.values(apiMocks).forEach((m) => m.mockReset());
});

describe('ProfileForm (ACC-09)', () => {
  it('sends only the changed fields, compacted', async () => {
    apiMocks.updateProfile.mockResolvedValue({
      ...profile,
      phone: '+201001234567',
      preferredCurrency: 'USD',
    });
    const u = userEvent.setup();
    render(
      <ProfileForm
        profile={profile}
        currencies={currencies}
        platformCurrency="USD"
      />,
    );
    expect(screen.getByLabelText(/^Email/)).toBeDisabled();
    await u.type(screen.getByLabelText(/^Phone/), '+20 100 123 4567');
    await u.selectOptions(screen.getByLabelText(/^Preferred currency/), 'USD');
    await u.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(apiMocks.updateProfile).toHaveBeenCalledWith({
        phone: '+201001234567',
        preferredCurrency: 'USD',
      }),
    );
    expect(toast.success).toHaveBeenCalledWith('Profile saved.');
    expect(reload).toHaveBeenCalled();
  });

  it('rejects a local phone number without calling the API', async () => {
    const u = userEvent.setup();
    render(
      <ProfileForm
        profile={profile}
        currencies={currencies}
        platformCurrency="USD"
      />,
    );
    await u.type(screen.getByLabelText(/^Phone/), '01001234567');
    await u.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/international number/)).toBeVisible();
    expect(apiMocks.updateProfile).not.toHaveBeenCalled();
  });

  it("shows the API's field error and saves nothing", async () => {
    apiMocks.updateProfile.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: {
          preferredCurrency: 'preferredCurrency is not supported',
        },
      }),
    );
    const u = userEvent.setup();
    render(
      <ProfileForm
        profile={profile}
        currencies={currencies}
        platformCurrency="USD"
      />,
    );
    await u.selectOptions(screen.getByLabelText(/^Preferred currency/), 'EGP');
    await u.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('preferredCurrency is not supported'),
    ).toBeVisible();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('keeps Save disabled until something changes', () => {
    render(
      <ProfileForm
        profile={profile}
        currencies={currencies}
        platformCurrency="USD"
      />,
    );
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });
});

describe('DeactivateAccount (ACC-12, GEN-03)', () => {
  async function open(u: ReturnType<typeof userEvent.setup>) {
    await u.click(
      screen.getByRole('button', { name: 'Deactivate my account' }),
    );
    return screen.getByRole('alertdialog');
  }

  it('says what happens to posts, itineraries, comments and reviews', () => {
    render(<DeactivateAccount />);
    const notice = screen.getByText(/will be hidden/);
    expect(notice).toHaveTextContent(
      /posts and public itineraries will be hidden/,
    );
    expect(notice).toHaveTextContent(
      /comments and reviews stay visible as "Deleted user"/,
    );
    expect(notice).not.toHaveTextContent(/reviews will be hidden/);
  });

  it('asks for the password and signs out on success', async () => {
    apiMocks.deactivateAccount.mockResolvedValue(undefined);
    const u = userEvent.setup();
    render(<DeactivateAccount />);
    const dialog = await open(u);
    await u.type(within(dialog).getByLabelText(/^Password/), 'Travel2026');
    await u.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(apiMocks.deactivateAccount).toHaveBeenCalledWith('Travel2026');
    expect(reload).toHaveBeenCalled();
  });

  it('does not call the API without a password', async () => {
    const u = userEvent.setup();
    render(<DeactivateAccount />);
    const dialog = await open(u);
    await u.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    expect(
      (await within(dialog).findAllByText('Enter your password to confirm.'))
        .length,
    ).toBeGreaterThan(0);
    expect(apiMocks.deactivateAccount).not.toHaveBeenCalled();
  });

  it('explains the upcoming-bookings block with a link to the bookings', async () => {
    apiMocks.deactivateAccount.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'UPCOMING_BOOKINGS_EXIST',
        message:
          'You have 1 upcoming or pending booking. Cancel or pay for them, or wait until your trips are over, before deactivating your account.',
      }),
    );
    const u = userEvent.setup();
    render(<DeactivateAccount />);
    const dialog = await open(u);
    await u.type(within(dialog).getByLabelText(/^Password/), 'Travel2026');
    await u.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    expect(
      await within(dialog).findByText(/upcoming or pending booking/),
    ).toBeVisible();
    await u.keyboard('{Escape}');
    expect(
      await screen.findByRole('link', { name: 'My bookings' }),
    ).toHaveAttribute('href', '/bookings');
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows a wrong password next to the field', async () => {
    apiMocks.deactivateAccount.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { password: 'Password is incorrect' },
      }),
    );
    const u = userEvent.setup();
    render(<DeactivateAccount />);
    const dialog = await open(u);
    await u.type(within(dialog).getByLabelText(/^Password/), 'Wrong2026');
    await u.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    expect(
      await within(dialog).findByText('Password is incorrect'),
    ).toBeVisible();
  });
});
