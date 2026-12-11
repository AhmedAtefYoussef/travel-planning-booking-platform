import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ChangePasswordForm } from './change-password-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ reload: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('../api/account-api', () => ({ changePassword: vi.fn() }));
vi.mock('../model/hard-navigate', () => ({ hardNavigate: vi.fn() }));

function leavePromptShown(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('Change password: unsaved changes (GEN-14)', () => {
  it('links Cancel back to the account page and guards typed passwords', async () => {
    const user = userEvent.setup();
    render(<ChangePasswordForm forced={false} role="USER" />);
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(leavePromptShown()).toBe(false);
    await user.type(screen.getByLabelText(/current password/i), 'secret');
    expect(leavePromptShown()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('alertdialog', { name: 'Discard your changes?' }),
    ).toBeInTheDocument();
  });

  it('offers no Cancel after a forced password change', () => {
    render(<ChangePasswordForm forced role="USER" />);
    expect(screen.queryByText('Cancel')).toBeNull();
  });
});
