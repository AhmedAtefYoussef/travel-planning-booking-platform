import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { UserProfile } from '@/shared/api/types';

// Radix's checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const replace = vi.fn();
const refresh = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh, push: vi.fn() }),
  useSearchParams: () => search,
}));

const reload = vi.fn().mockResolvedValue(undefined);
let authState: { status: string; user: UserProfile | null } = {
  status: 'guest',
  user: null,
};
vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth')>()),
  useAuth: () => ({ state: authState, reload, logout: vi.fn() }),
}));

const hardNavigate = vi.hoisted(() => vi.fn());
vi.mock('../model/hard-navigate', () => ({ hardNavigate }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

const apiMocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  changePassword: vi.fn(),
  updateProfile: vi.fn(),
  deactivateAccount: vi.fn(),
}));
vi.mock('../api/account-api', () => apiMocks);

import { ChangePasswordForm } from './change-password-form';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';

const user = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: '6730c5f1e4b0a1b2c3d4e5f6',
  name: 'Mona',
  email: 'mona@example.com',
  role: 'USER',
  status: 'ACTIVE',
  mustChangePassword: false,
  emailVerified: true,
  createdAt: '2026-11-11T10:00:00.000Z',
  ...overrides,
});

const err = (
  status: number,
  code: ApiError['code'],
  message: string,
  fieldErrors?: Record<string, string>,
) => new ApiError({ status, code, message, fieldErrors });

beforeEach(() => {
  replace.mockReset();
  hardNavigate.mockReset();
  refresh.mockReset();
  reload.mockClear();
  Object.values(apiMocks).forEach((m) => m.mockReset());
  search = new URLSearchParams();
  authState = { status: 'guest', user: null };
});

async function fillLogin(
  u: ReturnType<typeof userEvent.setup>,
  password = 'Travel2026',
) {
  await u.type(screen.getByLabelText(/^Email/), 'mona@example.com');
  await u.type(screen.getByLabelText(/^Password/), password);
  await u.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('LoginForm (ACC-04, ACC-05, ACC-10)', () => {
  it('validates before calling the API', async () => {
    const u = userEvent.setup();
    render(<LoginForm />);
    await u.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Enter your email address.')).toBeVisible();
    expect(screen.getByText('Enter your password.')).toBeVisible();
    expect(apiMocks.login).not.toHaveBeenCalled();
  });

  it('returns the guest to the page they wanted', async () => {
    search = new URLSearchParams({ next: '/bookings?page=2' });
    apiMocks.login.mockResolvedValue({ user: user(), homePath: '/' });
    const u = userEvent.setup();
    render(<LoginForm />);
    await fillLogin(u);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/bookings?page=2'),
    );
    expect(apiMocks.login).toHaveBeenCalledWith(
      'mona@example.com',
      'Travel2026',
    );
    expect(reload).toHaveBeenCalled();
  });

  it("lands on the role's home page, or the forced password change", async () => {
    apiMocks.login.mockResolvedValue({
      user: user({ role: 'HOTEL_MODERATOR', mustChangePassword: true }),
      homePath: '/moderator/hotel',
    });
    const u = userEvent.setup();
    render(<LoginForm />);
    await fillLogin(u);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/account/change-password'),
    );
  });

  it('shows the generic failure and clears the password', async () => {
    apiMocks.login.mockRejectedValue(
      err(401, 'INVALID_CREDENTIALS', 'Invalid email or password'),
    );
    const u = userEvent.setup();
    render(<LoginForm />);
    await fillLogin(u, 'WrongPass1');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password.',
    );
    expect(screen.getByLabelText(/^Password/)).toHaveValue('');
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows the lockout with the minutes left, and the suspended message', async () => {
    apiMocks.login.mockRejectedValueOnce(
      err(
        403,
        'ACCOUNT_LOCKED',
        'Your account is locked for 15 minutes; try again in 9 minutes.',
      ),
    );
    const u = userEvent.setup();
    render(<LoginForm />);
    await fillLogin(u);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'try again in 9 minutes',
    );

    apiMocks.login.mockRejectedValueOnce(err(403, 'ACCOUNT_SUSPENDED', 'x'));
    await u.type(screen.getByLabelText(/^Password/), 'Travel2026');
    await u.click(screen.getByRole('button', { name: 'Log in' }));
    expect(
      await screen.findByText(
        'Your account is suspended. Please contact support.',
      ),
    ).toBeVisible();
  });

  it('sends an already signed-in visitor on', async () => {
    authState = { status: 'authenticated', user: user({ role: 'ADMIN' }) };
    render(<LoginForm />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/admin'));
  });

  it('keeps next on the link to register', () => {
    search = new URLSearchParams({ next: '/hotels/abc' });
    render(<LoginForm />);
    expect(
      screen.getByRole('link', { name: 'Create an account' }),
    ).toHaveAttribute('href', '/register?next=%2Fhotels%2Fabc');
  });
});

describe('RegisterForm (ACC-01)', () => {
  async function fill(u: ReturnType<typeof userEvent.setup>, consent = true) {
    await u.type(screen.getByLabelText(/^Name/), 'Mona Hassan');
    await u.type(screen.getByLabelText(/^Email/), 'mona@example.com');
    await u.type(screen.getByLabelText(/^Password/), 'Travel2026');
    if (consent) await u.click(screen.getByRole('checkbox'));
    await u.click(screen.getByRole('button', { name: 'Create account' }));
  }

  it('requires consent', async () => {
    const u = userEvent.setup();
    render(<RegisterForm />);
    await fill(u, false);
    expect(
      await screen.findByText(
        'Accept the terms and privacy policy to continue.',
      ),
    ).toBeVisible();
    expect(apiMocks.register).not.toHaveBeenCalled();
  });

  it('registers, logs in and continues to next', async () => {
    search = new URLSearchParams({ next: '/checkout/hotel?hotelId=1' });
    apiMocks.register.mockResolvedValue(user());
    apiMocks.login.mockResolvedValue({ user: user(), homePath: '/' });
    const u = userEvent.setup();
    render(<RegisterForm />);
    await fill(u);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/checkout/hotel?hotelId=1'),
    );
    expect(apiMocks.register).toHaveBeenCalledWith({
      name: 'Mona Hassan',
      email: 'mona@example.com',
      password: 'Travel2026',
      acceptTerms: true,
    });
  });

  it('puts a taken email under the email field', async () => {
    apiMocks.register.mockRejectedValue(
      err(409, 'EMAIL_ALREADY_REGISTERED', 'Email already registered'),
    );
    const u = userEvent.setup();
    render(<RegisterForm />);
    await fill(u);
    expect(
      await screen.findByText(
        'This email is already registered. Log in instead.',
      ),
    ).toBeVisible();
    expect(apiMocks.login).not.toHaveBeenCalled();
  });

  it("shows the API's field errors next to the inputs (GEN-02)", async () => {
    apiMocks.register.mockRejectedValue(
      err(400, 'VALIDATION_FAILED', 'Validation failed', {
        password: 'password must contain a digit',
      }),
    );
    const u = userEvent.setup();
    render(<RegisterForm />);
    await fill(u);
    expect(
      await screen.findByText('password must contain a digit'),
    ).toBeVisible();
  });

  it('falls back to the login page if the automatic login fails', async () => {
    apiMocks.register.mockResolvedValue(user());
    apiMocks.login.mockRejectedValue(err(429, 'TOO_MANY_REQUESTS', 'x'));
    const u = userEvent.setup();
    render(<RegisterForm />);
    await fill(u);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });
});

describe('ChangePasswordForm (ACC-08, ACC-07a)', () => {
  async function fill(
    u: ReturnType<typeof userEvent.setup>,
    current: string,
    next: string,
    repeat = next,
  ) {
    await u.type(
      screen.getByLabelText(/^(Current|Temporary) password/),
      current,
    );
    await u.type(screen.getByLabelText(/^New password/), next);
    await u.type(screen.getByLabelText(/^Repeat new password/), repeat);
    await u.click(screen.getByRole('button', { name: 'Change password' }));
  }

  it('checks the repeat before calling the API', async () => {
    const u = userEvent.setup();
    render(<ChangePasswordForm forced={false} role="USER" />);
    await fill(u, 'Travel2026', 'Journey2027', 'Journey2028');
    expect(
      await screen.findByText('The two new passwords do not match.'),
    ).toBeVisible();
    expect(apiMocks.changePassword).not.toHaveBeenCalled();
  });

  it('shows a wrong current password next to its field', async () => {
    apiMocks.changePassword.mockRejectedValue(
      err(400, 'VALIDATION_FAILED', 'Validation failed', {
        currentPassword: 'Current password is incorrect',
      }),
    );
    const u = userEvent.setup();
    render(<ChangePasswordForm forced={false} role="USER" />);
    await fill(u, 'Wrong2026', 'Journey2027');
    expect(
      await screen.findByText('Current password is incorrect'),
    ).toBeVisible();
  });

  it('after a forced change, continues to next', async () => {
    search = new URLSearchParams({ next: '/moderator/hotel' });
    apiMocks.changePassword.mockResolvedValue(undefined);
    const u = userEvent.setup();
    render(<ChangePasswordForm forced role="HOTEL_MODERATOR" />);
    await fill(u, 'Temp2026x', 'MyOwn2027');
    // A full navigation, not the router: its cache still holds redirects from before the change.
    await waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledWith('/moderator/hotel'),
    );
    expect(replace).not.toHaveBeenCalled();
    expect(apiMocks.changePassword).toHaveBeenCalledWith(
      'Temp2026x',
      'MyOwn2027',
    );
    expect(reload).toHaveBeenCalled();
  });

  it('a normal change stays on the page and clears the form', async () => {
    apiMocks.changePassword.mockResolvedValue(undefined);
    const u = userEvent.setup();
    render(<ChangePasswordForm forced={false} role="USER" />);
    await fill(u, 'Travel2026', 'Journey2027');
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^New password/)).toHaveValue('');
  });
});
