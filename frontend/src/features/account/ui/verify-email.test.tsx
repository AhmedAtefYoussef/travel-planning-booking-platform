import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VerifyEmail, MISSING_TOKEN } from './verify-email';

const search = { value: '' };
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}));
const calls: string[] = [];
let outcome: () => Promise<string> = () => Promise.resolve('');
vi.mock('../api/account-api', () => ({
  verifyEmail: (token: string) => {
    calls.push(token);
    return outcome();
  },
}));

/** ACC-02: the verify page calls the API once with the token and reports the outcome. */
describe('VerifyEmail (ACC-02)', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('verifies with the token from the link and confirms', async () => {
    search.value = 'token=abc';
    outcome = () =>
      Promise.resolve('Your email is verified. You can now book.');
    render(<VerifyEmail />);
    expect(await screen.findByText(/email is verified/i)).toBeTruthy();
    expect(calls).toEqual(['abc']);
  });

  it('explains a link without a token and calls nothing', () => {
    search.value = '';
    render(<VerifyEmail />);
    expect(screen.getByText(MISSING_TOKEN)).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('shows the API message for a used or expired link', async () => {
    search.value = 'token=abc';
    outcome = () => Promise.reject(new Error('boom'));
    render(<VerifyEmail />);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
