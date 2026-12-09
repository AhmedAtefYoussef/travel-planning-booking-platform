import { describe, expect, it } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import {
  accountActions,
  assignedProviderLabel,
  providerKey,
  describeActionError,
  reasonBody,
} from './account-actions';

describe('accountActions', () => {
  it.each([
    [
      'USER',
      'ACTIVE',
      { suspend: true, reactivate: false, resetPassword: true },
    ],
    [
      'USER',
      'SUSPENDED',
      { suspend: false, reactivate: true, resetPassword: true },
    ],
    [
      'USER',
      'DEACTIVATED',
      { suspend: false, reactivate: false, resetPassword: true },
    ],
    [
      'AIRLINE_MODERATOR',
      'ACTIVE',
      { suspend: true, reactivate: false, resetPassword: true },
    ],
    [
      'HOTEL_MODERATOR',
      'SUSPENDED',
      { suspend: false, reactivate: true, resetPassword: true },
    ],
    [
      'ADMIN',
      'ACTIVE',
      { suspend: false, reactivate: false, resetPassword: false },
    ],
    [
      'ADMIN',
      'SUSPENDED',
      { suspend: false, reactivate: false, resetPassword: false },
    ],
  ] as const)('%s / %s', (role, status, expected) => {
    expect(accountActions({ role, status })).toEqual(expected);
  });
});

describe('reasonBody', () => {
  it('trims the reason and leaves it out when empty', () => {
    expect(reasonBody('  Spam  ')).toEqual({ reason: 'Spam' });
    expect(reasonBody('   ')).toEqual({});
    expect(reasonBody('')).toEqual({});
  });
});

describe('assignedProviderLabel', () => {
  it('names the type and the id, and is null without a provider', () => {
    expect(
      assignedProviderLabel({ type: 'AIRLINE', providerId: 'abc123' }),
    ).toBe('Airline · abc123');
    expect(assignedProviderLabel({ type: 'HOTEL', providerId: 'h9' })).toBe(
      'Hotel · h9',
    );
    expect(assignedProviderLabel(undefined)).toBeNull();
  });

  it('shows the provider name when it was looked up, and the id otherwise (GEN-15)', () => {
    const airline = { type: 'AIRLINE', providerId: 'abc123' } as const;
    const names = { [providerKey(airline)]: 'EgyptAir' };
    expect(assignedProviderLabel(airline, names)).toBe('Airline · EgyptAir');
    expect(
      assignedProviderLabel({ type: 'HOTEL', providerId: 'abc123' }, names),
    ).toBe('Hotel · abc123');
  });
});

describe('describeActionError', () => {
  const api = (code: ApiError['code'], message = 'API says no.') =>
    new ApiError({ status: 409, code, message });

  it('switches on the code', () => {
    expect(describeActionError(api('NOT_FOUND'))).toMatch(/no longer exists/);
    expect(describeActionError(api('FORBIDDEN'))).toMatch(/not allowed/);
    expect(describeActionError(api('CONFLICT', 'Already suspended.'))).toBe(
      'Already suspended. Refresh the page to see the current state.',
    );
    expect(describeActionError(api('VALIDATION_FAILED', 'Bad input.'))).toBe(
      'Bad input.',
    );
  });

  it('has a generic message for anything else', () => {
    expect(describeActionError(new Error('boom'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});
