import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import type { AdminAccount } from '../model/types';
import {
  AccountRowActions,
  type AccountActionApi,
} from './account-row-actions';

function account(overrides: Partial<AdminAccount>): AdminAccount {
  return {
    id: '6730c5f1e4b0a1b2c3d4e5f6',
    name: 'Mona Hassan',
    email: 'mona@example.com',
    role: 'USER',
    status: 'ACTIVE',
    registeredAt: '2026-11-11T10:00:00.000Z',
    ...overrides,
  };
}

function fakeApi(overrides: Partial<AccountActionApi> = {}): AccountActionApi {
  return {
    suspend: vi.fn().mockResolvedValue({}),
    reactivate: vi.fn().mockResolvedValue({}),
    resetPassword: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function setup(row: AdminAccount, api = fakeApi(), onChanged = vi.fn()) {
  render(<AccountRowActions account={row} api={api} onChanged={onChanged} />);
  return { api, onChanged };
}

const has = (name: RegExp) => screen.queryByRole('button', { name }) !== null;

describe('AccountRowActions: which actions apply', () => {
  it('an active user can be suspended or have the password reset, not reactivated', () => {
    setup(account({}));
    expect(has(/^Suspend /)).toBe(true);
    expect(has(/^Reset password for /)).toBe(true);
    expect(has(/^Reactivate /)).toBe(false);
  });

  it('a suspended moderator can be reactivated, not suspended again', () => {
    setup(account({ role: 'HOTEL_MODERATOR', status: 'SUSPENDED' }));
    expect(has(/^Reactivate /)).toBe(true);
    expect(has(/^Reset password for /)).toBe(true);
    expect(has(/^Suspend /)).toBe(false);
  });

  it('a deactivated account can only have its password reset', () => {
    setup(account({ status: 'DEACTIVATED' }));
    expect(has(/^Suspend /)).toBe(false);
    expect(has(/^Reactivate /)).toBe(false);
    expect(has(/^Reset password for /)).toBe(true);
  });

  it('an admin has no actions at all', () => {
    setup(account({ role: 'ADMIN' }));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('No actions')).toBeInTheDocument();
  });
});

describe('AccountRowActions: suspending', () => {
  it('asks for confirmation, sends the reason and refreshes the list', async () => {
    const user = userEvent.setup();
    const { api, onChanged } = setup(account({}));
    await user.click(
      screen.getByRole('button', { name: 'Suspend Mona Hassan' }),
    );
    expect(api.suspend).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/Reason/), 'Spam reports');
    await user.click(screen.getByRole('button', { name: 'Suspend account' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(api.suspend).toHaveBeenCalledWith(
      '6730c5f1e4b0a1b2c3d4e5f6',
      'Spam reports',
    );
  });

  it('keeps the dialog open and explains a 409', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      suspend: vi.fn().mockRejectedValue(
        new ApiError({
          status: 409,
          code: 'CONFLICT',
          message: 'The account is already suspended.',
        }),
      ),
    });
    const { onChanged } = setup(account({}), api);
    await user.click(
      screen.getByRole('button', { name: 'Suspend Mona Hassan' }),
    );
    await user.click(screen.getByRole('button', { name: 'Suspend account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The account is already suspended. Refresh the page',
    );
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('AccountRowActions: resetting a password', () => {
  it('shows the rules, sends the password and tells the admin what happens next', async () => {
    const user = userEvent.setup();
    const { api } = setup(account({}));
    await user.click(
      screen.getByRole('button', { name: 'Reset password for Mona Hassan' }),
    );
    const field = screen.getByLabelText(/^Temporary password/);
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Use at least 8 characters.')).toBeVisible();
    expect(api.resetPassword).not.toHaveBeenCalled();

    await user.type(field, 'Temp2026x');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() =>
      expect(api.resetPassword).toHaveBeenCalledWith(
        '6730c5f1e4b0a1b2c3d4e5f6',
        'Temp2026x',
      ),
    );
    expect(
      await screen.findByText(
        /must change the temporary password at the next login/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Temporary password/)).toBeNull();
  });

  it('generates a password that passes the rules and can be revealed', async () => {
    const user = userEvent.setup();
    setup(account({}));
    await user.click(
      screen.getByRole('button', { name: 'Reset password for Mona Hassan' }),
    );
    const field = screen.getByLabelText(/^Temporary password/);
    expect(field).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Generate' }));
    expect(field).toHaveAttribute('type', 'text');
    expect((field as HTMLInputElement).value).toHaveLength(16);
  });

  it('places the API field error next to the password', async () => {
    const user = userEvent.setup();
    const api = fakeApi({
      resetPassword: vi.fn().mockRejectedValue(
        new ApiError({
          status: 400,
          code: 'VALIDATION_FAILED',
          message: 'Validation failed',
          fieldErrors: { temporaryPassword: 'Too common a password.' },
        }),
      ),
    });
    setup(account({}), api);
    await user.click(
      screen.getByRole('button', { name: 'Reset password for Mona Hassan' }),
    );
    await user.type(screen.getByLabelText(/^Temporary password/), 'Password1');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Too common a password.')).toBeVisible();
  });
});
