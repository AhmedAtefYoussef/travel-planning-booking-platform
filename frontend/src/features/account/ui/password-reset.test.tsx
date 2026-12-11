import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';

let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => search,
}));

const apiMocks = vi.hoisted(() => ({
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
}));
vi.mock('../api/account-api', () => apiMocks);

import { ForgotPasswordForm } from './forgot-password-form';
import { INVALID_LINK, ResetPasswordForm } from './reset-password-form';

const TOKEN = 'a'.repeat(40) + '_-Z';
const GENERIC =
  'If an account uses this email, we sent it a link to reset the password. The link works once, for 30 minutes.';

beforeEach(() => {
  Object.values(apiMocks).forEach((m) => m.mockReset());
  search = new URLSearchParams();
});

describe('ForgotPasswordForm: ACC-07', () => {
  it('ACC-07 sends the email and shows the API message whatever the account', async () => {
    apiMocks.forgotPassword.mockResolvedValue(GENERIC);
    const u = userEvent.setup();
    render(<ForgotPasswordForm />);
    await u.type(screen.getByLabelText(/email/i), ' mona@example.com ');
    await u.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(apiMocks.forgotPassword).toHaveBeenCalledWith('mona@example.com');
    expect(await screen.findByRole('status')).toHaveTextContent(GENERIC);
    expect(
      screen.getByRole('link', { name: 'Back to log in' }),
    ).toHaveAttribute('href', '/login');

    await u.click(screen.getByRole('button', { name: 'try again' }));
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  });

  it('ACC-07 checks the email before sending', async () => {
    const u = userEvent.setup();
    render(<ForgotPasswordForm />);
    await u.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(
      await screen.findByText('Enter your email address.'),
    ).toBeInTheDocument();
    await u.type(screen.getByLabelText(/email/i), 'not-an-email');
    await u.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeInTheDocument();
    expect(apiMocks.forgotPassword).not.toHaveBeenCalled();
  });

  it('ACC-07 shows the rate limit as a form error', async () => {
    apiMocks.forgotPassword.mockRejectedValue(
      new ApiError({
        status: 429,
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many attempts. Try again in a minute.',
      }),
    );
    const u = userEvent.setup();
    render(<ForgotPasswordForm />);
    await u.type(screen.getByLabelText(/email/i), 'mona@example.com');
    await u.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please wait a moment and try again.',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('ResetPasswordForm: ACC-07', () => {
  const fill = async (
    u: ReturnType<typeof userEvent.setup>,
    password = 'Journey2027',
    repeat = password,
  ) => {
    await u.type(screen.getByLabelText(/^new password/i), password);
    await u.type(screen.getByLabelText(/repeat new password/i), repeat);
    await u.click(screen.getByRole('button', { name: 'Set new password' }));
  };

  it('ACC-07 sets the new password from the link and sends the user to log in', async () => {
    search = new URLSearchParams({ token: TOKEN });
    apiMocks.resetPassword.mockResolvedValue(undefined);
    const u = userEvent.setup();
    render(<ResetPasswordForm />);
    await fill(u);

    expect(apiMocks.resetPassword).toHaveBeenCalledWith(TOKEN, 'Journey2027');
    expect(await screen.findByRole('status')).toHaveTextContent(
      /every device was signed out/,
    );
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('ACC-07 checks the password rules and the repeat before calling the API', async () => {
    search = new URLSearchParams({ token: TOKEN });
    const u = userEvent.setup();
    render(<ResetPasswordForm />);
    await fill(u, 'onlyletters', 'different1');
    expect(
      await screen.findByText('Include at least one digit.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The two new passwords do not match.'),
    ).toBeInTheDocument();
    expect(apiMocks.resetPassword).not.toHaveBeenCalled();
  });

  it.each([[null], ['short'], ['x'.repeat(43) + '!']])(
    'ACC-07 offers a new link at once when the token is %s',
    (token) => {
      search = new URLSearchParams(token === null ? {} : { token });
      render(<ResetPasswordForm />);
      expect(screen.getByRole('alert')).toHaveTextContent(INVALID_LINK);
      expect(
        screen.getByRole('link', { name: 'Request a new link' }),
      ).toHaveAttribute('href', '/forgot-password');
      expect(screen.queryByLabelText(/^new password/i)).not.toBeInTheDocument();
    },
  );

  it('ACC-07 offers a new link when the API says it is used or expired', async () => {
    search = new URLSearchParams({ token: TOKEN });
    apiMocks.resetPassword.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { token: INVALID_LINK },
      }),
    );
    const u = userEvent.setup();
    render(<ResetPasswordForm />);
    await fill(u);
    expect(await screen.findByRole('alert')).toHaveTextContent(INVALID_LINK);
    expect(
      screen.getByRole('link', { name: 'Request a new link' }),
    ).toBeInTheDocument();
  });

  it('ACC-07 puts an API password error next to the field', async () => {
    search = new URLSearchParams({ token: TOKEN });
    apiMocks.resetPassword.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: { newPassword: 'Use at most 72 bytes.' },
      }),
    );
    const u = userEvent.setup();
    render(<ResetPasswordForm />);
    await fill(u);
    expect(
      await screen.findByText('Use at most 72 bytes.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(apiMocks.resetPassword).toHaveBeenCalledTimes(1);
  });
});
