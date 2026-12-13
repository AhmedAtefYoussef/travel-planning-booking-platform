import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ResendVerification } from './resend-verification';

let outcome: () => Promise<string> = () => Promise.resolve('');
vi.mock('../api/account-api', () => ({
  resendVerification: () => outcome(),
}));

/** ACC-02: the profile offers a new verification link while the email is unverified. */
describe('ResendVerification (ACC-02)', () => {
  it('asks for a new link and confirms', async () => {
    outcome = () =>
      Promise.resolve('We sent a new verification link to your email.');
    render(<ResendVerification />);
    await userEvent.click(screen.getByRole('button', { name: /new link/i }));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      'We sent a new verification link to your email.',
    );
  });

  it('shows an error when it cannot send', async () => {
    outcome = () => Promise.reject(new Error('down'));
    render(<ResendVerification />);
    await userEvent.click(screen.getByRole('button', { name: /new link/i }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
